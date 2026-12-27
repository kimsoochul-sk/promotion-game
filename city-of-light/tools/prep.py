import numpy as np,sys,datetime as dt,geopandas as g,pandas as pd,shapely,json
from scipy import ndimage as ni
S=sys.argv[1];P=np.load(f'{S}/city/pts7.npy',mmap_mode='r');P=np.array(P)
for q in np.percentile(P[:,5],[.5,50,99.5]):print('flown',dt.datetime(1980,1,6)+dt.timedelta(seconds=1e9+q))
k=np.cos(np.radians(40.7495))
def merc(lo,la):return np.array([lo*111319.4908,np.log(np.tan(np.pi/4+np.radians(la)/2))*6378137])
a,b=merc(-74.0165,40.6985),merc(-73.9575,40.8005);u=(b-a)/np.hypot(*(b-a));O=merc(-73.9857,40.7484)
def loc(x,y):dx,dy=(x-O[0])*k,(y-O[1])*k;return dx*u[1]-dy*u[0],dx*u[0]+dy*u[1]   # e: across town, n: uptown
P=P[(P[:,4]!=7)&(P[:,2]<560)&(P[:,2]>-8)];e,n=loc(P[:,0],P[:,1]);z=P[:,2]
# drop lonely points (birds, noise): fewer than 3 in a 27-cell neighbourhood of 6 m voxels
vx=((e+4500)//8).astype(np.int32),((n+9000)//8).astype(np.int32),((z+16)//8).astype(np.int32);sh=[int(q.max())+2 for q in vx];fl=np.ravel_multi_index(vx,sh)
V=np.bincount(fl,minlength=np.prod(sh)).astype('f4').reshape(sh);V=ni.uniform_filter(V,3,mode='constant')*27;ok=V.ravel()[fl]>=5;del V,fl,vx;print('dropped lonely',(~ok).sum(),'max z',z[ok].max(),flush=True)
e,n,z,I,cl=e[ok],n[ok],z[ok],P[ok,3],P[ok,4];del P
# ground surface on a 10 m grid
gw=10;gx,gy=((e+4500)//gw).astype(int),((n+9000)//gw).astype(int);NX,NY=gx.max()+1,gy.max()+1
G=np.full(NX*NY,np.nan);m=(cl==2)|(cl==18);f=gx*NY+gy;s=np.bincount(f[m],z[m],NX*NY);w=np.bincount(f[m],minlength=NX*NY);G=np.where(w>0,s/np.maximum(w,1),np.nan).reshape(NX,NY)
i=ni.distance_transform_edt(np.isnan(G),return_distances=False,return_indices=True);G=ni.gaussian_filter(G[tuple(i)],1);h=z-G[gx,gy]
# buildings
B=g.read_parquet(S+'/city/b.parquet').to_crs(3857);B['cen']=B.geometry.representative_point();ce,cn=loc(B.cen.x.values,B.cen.y.values);B['e'],B['n']=ce,cn
xy=np.array(shapely.get_coordinates(B.geometry.values));qe,qn=loc(xy[:,0],xy[:,1]);B=B.set_geometry(g.GeoSeries(shapely.set_coordinates(B.geometry.values.copy(),np.stack([qe,qn],1)),index=B.index))
B=B[(B.e.abs()<1900)&(B.n>-6300)&(B.n<7000)].reset_index(drop=True)
tr=shapely.STRtree(B.geometry.values);hi=h>2.5;ix=np.flatnonzero(hi);own=np.full(len(e),-1,np.int32)
pi,bi=tr.query(shapely.points(e[ix],n[ix]),predicate='intersects');own[ix[pi]]=bi
c=np.bincount(own[own>=0],minlength=len(B));d=pd.DataFrame({'b':own[own>=0],'h':h[own>=0]}).groupby('b').h;B['pts']=c;B['roof']=d.quantile(.95);B['top']=d.quantile(.999)
B['name']=[x.get('primary') if isinstance(x,dict) else None for x in B.names];B['top']=d.max()
B[['e','n','pts','roof','top','name','height','geometry']].to_pickle('B.pkl');np.savez('clean.npz',e=e.astype('f4'),n=n.astype('f4'),z=z.astype('f4'),h=h.astype('f4'),I=I.astype('u2'),own=own,cl=cl.astype('u1'))
print(len(e),'points',len(B),'buildings, measured',(c>20).sum())
PUB={'Empire State Building':443,'Chrysler Building':319,'One World Trade Center':541,'Woolworth Building':241,'30 Rockefeller Plaza':259,'Bank of America Tower':366,'MetLife Building':246,'New York Times Building':319,'Flatiron Building':87,'Citigroup Center':279,'601 Lexington Avenue':279,'432 Park Avenue':426,'8 Spruce Street':265,'One57':306}
for q,p in PUB.items():
    r=B[B.name.fillna('').str.contains(q,case=False,regex=False)]
    for t in r.sort_values('pts',ascending=False).head(1).itertuples():print(f'{t.name[:40]:40} tip {t.top:6.1f} published {p}  overture {t.height}  pts {t.pts}')
