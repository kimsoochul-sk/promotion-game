"""Rebuilds rainier/data from public sources (USGS 3DEP, USGS trails and names, Copernicus Sentinel-2 on AWS).

  pip install rasterio geopandas pyogrio pillow
  python3 build_data.py SOURCES OUT [rasters]

SOURCES holds dl/names/n.zip (DomesticNames_WA_Text.zip) and dl/tran/t.zip (TRAN_Washington_State_Shape.zip),
both from https://prd-tnm.s3.amazonaws.com/. Add "rasters" to also rebuild the elevation and satellite images.
"""
import rasterio,numpy as np,sys,os,json,urllib.request,zipfile,io
import geopandas as g,pandas as pd
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from shapely.geometry import box,LineString,Point
from shapely.ops import unary_union,snap,linemerge
from PIL import Image
os.environ['GDAL_DISABLE_READDIR_ON_OPEN']='EMPTY_DIR'
S,O=sys.argv[1:3]
W,N,L,n=582000,5203000,26000,2048;r=L/n
def rasters():
    def get(url,rs):
        with rasterio.open('/vsicurl/'+url) as d, WarpedVRT(d,crs='EPSG:32610',transform=from_origin(W,N,r,r),width=n,height=n,resampling=rs,dtype='float32',nodata=0) as v: return v.read(1)
    z=get('https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n47w122/USGS_13_n47w122.tif',Resampling.cubic)
    print('z',z.min(),z.max())
    q=np.round(z*2).astype(np.uint16)
    Image.fromarray(np.dstack([q>>8,q&255,q*0]).astype(np.uint8)).save(O+'/height.webp',lossless=True,quality=100,method=6)
    base='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/10/T/%s/2023/8/S2B_10T%s_20230815_0_L2A/'
    m=json.load(urllib.request.urlopen(base%('ES','ES')+'S2B_10TES_20230815_0_L2A.json'))['properties']
    print({k:v for k,v in m.items() if 'sun' in k or 'offset' in k or k=='datetime' or 'baseline' in k})
    B=[]
    for b in('B04','B03','B02'):
        a,c=[get(base%(t,t)+b+'.tif',Resampling.bilinear) for t in('ES','ET')]
        print(b,np.median(a[a>0]),np.median(c[c>0]),'seam diff',np.median((a-c)[(a>0)&(c>0)]))
        B.append(np.where(a>0,a,c))
    refl=np.stack(B)
    if not m.get('earthsearch:boa_offset_applied'): refl-=1000
    refl=np.clip(refl/10000,.001,None);print('refl pct',np.percentile(refl,[1,25,50,75,95,99],axis=(1,2)).T.round(3))
    # take the satellite's own sunlight out (C-correction) so the page can relight it
    gy,gx=np.gradient(z,r);gy=-gy;el,az=np.radians(m['view:sun_elevation']),np.radians(m['view:sun_azimuth'])
    ci=(-gx*np.sin(az)*np.cos(el)-gy*np.cos(az)*np.cos(el)+np.sin(el))/np.sqrt(1+gx**2+gy**2)
    refl*=np.clip((np.sin(el)+.35)/(np.clip(ci,0,1)+.35),.6,2.2)
    Image.fromarray((np.sqrt(np.clip(refl,0,1))*255).round().astype(np.uint8).transpose(1,2,0)).save(O+'/albedo.jpg',quality=86,subsampling=0,optimize=True)
if 'rasters' in sys.argv: rasters()
# trails
b=box(W+30,N-L+30,W+L-30,N-30);bb=tuple(g.GeoSeries([b],crs=32610).to_crs(4269).total_bounds)
t=g.read_file(f'zip://{S}/dl/tran/t.zip!Shape/Trans_TrailSegment.shp',bbox=bb).to_crs(32610).clip(b).explode(index_parts=False)
t=t[t.length>5].reset_index(drop=True)
SN=float(os.environ.get('SNAP',100))
geo=[[p[:2] for p in x.coords] for x in t.geometry]
def insert(c,p,tol=.5):                 # make p a vertex of line c, return the vertex used
    y=LineString(c);s=y.project(Point(p));k=[0]
    for a,b2 in zip(c,c[1:]):k.append(k[-1]+np.hypot(a[0]-b2[0],a[1]-b2[1]))
    m=int(np.argmin(np.abs(np.array(k)-s)))
    if abs(k[m]-s)<=tol:return c[m]
    c.insert(int(np.searchsorted(k,s)),tuple(p));return tuple(p)
# trails that cross get a shared vertex
x=0
for i in range(len(geo)):
    for j in range(i):
        a,b2=LineString(geo[i]),LineString(geo[j])
        if not a.intersects(b2):continue
        h=a.intersection(b2);pts=[q for q in getattr(h,'geoms',[h])]
        for q in pts:
            for p in ([q.coords[0]] if q.geom_type=='Point' else [q.coords[0],q.coords[-1]]):
                v=insert(geo[i],p[:2],.01);w=insert(geo[j],p[:2],.01);x+=1
                if v!=w:geo[j][geo[j].index(w)]=v
# ends that stop just short of another trail are joined to it with a short link
links=[]
for i,c in enumerate(geo):
    for e in(0,-1):
        p=Point(c[e]);near=sorted((p.distance(LineString(y)),j) for j,y in enumerate(geo) if j!=i)
        for k,(d,j) in enumerate(near):     # the nearest within SN, and every other one within 8 m
            if d>(8 if k else SN):break
            y=geo[j];l=LineString(y);q=l.interpolate(l.project(p));links.append((i,[c[e],insert(y,(q.x,q.y))]))
print('crossings',x,'links',len(links))
names=t['name'].fillna('Unnamed trail').replace({'Wonderland':'Wonderland Trail','Avalanche Lilly':'Avalanche Lily','Mcclure Rock':'McClure Rock'}).tolist()
N0=sorted(set(names));edges=[]
for c,nm in [*zip(geo,names),*((l,names[i]) for i,l in links)]:
    edges.append([N0.index(nm)]+[int(round(v)) for p in c for v in(p[0]-W,N-p[1])])
import collections
json.dump({'names':N0,'edges':edges},open(O+'/trails.json','w'),separators=(',',':'))
p=pd.read_csv(io.BytesIO(zipfile.ZipFile(S+'/dl/names/n.zip').read('Text/DomesticNames_WA.txt')),sep='|',encoding='utf-8-sig')
p=g.GeoDataFrame(p,geometry=g.points_from_xy(p.prim_long_dec,p.prim_lat_dec),crs=4269).to_crs(32610);p=p[p.within(b)]
keep={'Summit':'s','Glacier':'g','Falls':'w','Lake':'w','Populated Place':'p','Flat':'f','Gap':'f','Ridge':'s','Pillar':'s','Cliff':'s'}
top=['Mount Rainier','Paradise','Longmire','Sunrise','Little Tahoma Peak','Liberty Cap','Emmons Glacier','Carbon Glacier','Nisqually Glacier','Winthrop Glacier','Mowich Lake','Camp Muir Saddle','Willis Wall','Tahoma Glacier','Kautz Glacier','Mystic Lake','Panorama Point','Comet Falls','Burroughs Mountain','Steamboat Prow','Spray Park','Reflection Lakes','Summer Land','Mount Fremont','Pinnacle Peak','Cowlitz Glacier','Ingraham Glacier','South Tahoma Glacier','Panhandle Gap']
rows=[]
for a in p.itertuples():
    if a.feature_class in keep and a.feature_name!='Nisqually Vista':
        rk=top.index(a.feature_name) if a.feature_name in top else 60+{'g':0,'w':10,'p':0,'s':5,'f':12}[keep[a.feature_class]]
        rows.append([a.feature_name,keep[a.feature_class],round(a.geometry.x-W),round(N-a.geometry.y),rk])
rows.sort(key=lambda r:r[4]);json.dump(rows,open(O+'/places.json','w'),separators=(',',':'),ensure_ascii=False)
print(len(edges),len(rows),[r for r in rows[:18]])
