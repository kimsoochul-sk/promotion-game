import numpy as np,pandas as pd,geopandas as g,shapely,json,sys,re,collections
from PIL import Image
OUT=sys.argv[1]
d=np.load('clean.npz');e,n,z,h,I=[d[k] for k in('e','n','z','h','I')];del d
B=pd.read_pickle('B.pkl').reset_index(drop=True);B['area']=shapely.area(B.geometry.values)
# the outline data swaps Citigroup Center with the church under it: keep the tower
# and Grand Central's outline is its underground extent, 15 hectares of other people's buildings
B=B[(B.name.fillna('')!="Saint Peter's Lutheran Church")&(B.area<100000)].sort_values('area',ascending=False).reset_index(drop=True)
G=B.geometry.values;tr=shapely.STRtree(G);inn=shapely.buffer(G,-1.5)
ix=np.flatnonzero(h>2.5);pt=shapely.points(e[ix],n[ix]);pi,bi=tr.query(pt,predicate='intersects')
o=np.argsort(bi,kind='stable');own=np.full(len(e),-1,np.int32);own[ix[pi[o]]]=bi[o]   # smaller outlines win where they overlap
m=np.flatnonzero(own>=0);core=np.zeros(len(e),bool);shapely.prepare(inn);core[m]=shapely.contains_xy(inn[own[m]],e[m],n[m])
def stats(sel):
    q=pd.DataFrame({'b':own[sel],'h':h[sel]});k=q.groupby('b').h;r=pd.DataFrame({'c':k.size(),'top':k.max(),'p':k.quantile(.98),'roof':k.quantile(.9)})
    q=q.sort_values(['b','h'],ascending=[True,False]);r['t4']=q[q.groupby('b').cumcount()==3].set_index('b').h;return r
r=stats(m[core[m]]).reindex(range(len(B)))
# tip: the highest point, if at least three more sit within 12 m under it; otherwise the 98th percentile
B['c']=r.c.fillna(0).astype(int);B['top']=np.where((r.top-r.t4<12),r.top,r.p);ok=(B.c>=12)
print('measured',ok.sum());print(B[ok].sort_values('top',ascending=False)[['name','top','height','c','area']].head(22).round(1).to_string())
q=B[ok&B.height.notna()&(B.height>8)];x=(q.top-q.height);print('vs published outline heights: n',len(q),'median diff %.1f m, within 5 m %.0f%%'%(x.median(),(x.abs()<5).mean()*100))
# ---- thin for the browser
rng=np.random.default_rng(1);p=rng.permutation(len(e));roof=np.nan_to_num(r.roof.values);rf=np.where(own>=0,roof[own],0)
tall=(own>=0)&(h>45);wall=(own>=0)&(h<rf-4)&(rf>25);wat=(z<.4)&(h<1.5)
def pick(m,s):
    i=p[m[p]];k=(((e[i]+4500)//s).astype(np.int64)*20000+((n[i]+9000)//s).astype(np.int64))*2000+((z[i]+16)//s).astype(np.int64);return i[np.unique(k,return_index=True)[1]]
A=[pick(tall,3.2),pick(wall&~tall,4.4),pick((own>=0)&~tall&~wall,5.2),pick((own<0)&(h>2.5)&~wat,8.),pick((h<=2.5)&~wat&(own<0),10.)];i=np.concatenate(A);print([len(a) for a in A],len(i))
kind=np.where(own[i]>=0,1,np.where(h[i]>2.5,2,0));w=np.flatnonzero(kind==2);a,b=tr.query(shapely.points(e[i[w]],n[i[w]]),predicate='dwithin',distance=4.5)
nr=np.zeros(len(w),bool);nr[a]=h[i[w[a]]]<np.nan_to_num(B.top.values)[b]+3;kind[w[nr]]=1;kind[(kind==2)&(h[i]>32)]=1
X0,Y0=-3300,-7400;print('range',e[i].min(),e[i].max(),n[i].min(),n[i].max())
X=np.round((e[i]-X0)*5).astype(int);Y=np.round((n[i]-Y0)*4).astype(int);Z=np.round((np.clip(z[i],-5,560)+5)*20).astype(int);h8=np.clip(np.round(np.clip(h[i],0,None)/2),0,255).astype(int);it=np.clip(np.sqrt(I[i]/160)*63,0,63).astype(int)
assert X.min()>=0 and X.max()<65536 and Y.min()>=0 and Y.max()<65536
part=rng.integers(0,4,len(i));meta={'x0':X0,'y0':Y0,'parts':[]}
for k in range(4):
    s=np.flatnonzero(part==k);s=s[np.lexsort((X[s],Y[s]//160,X[s]//200))]
    def dl(v):q=np.diff(v,prepend=0)%65536;return[q>>8,q&255]
    pl=dl(X[s])+dl(Y[s])+dl(Z[s])+[h8[s],kind[s]*64+it[s]];pl.append(pl[0]*0)
    N=len(s);W=2048;H=-(-N//W);im=[np.pad(c,(0,W*H-N)).reshape(H,W) for c in pl]
    Image.fromarray(np.concatenate([np.dstack(im[j:j+3]) for j in(0,3,6)]).astype('u1')).save(f'{OUT}/p{k}.webp',lossless=True,quality=60,method=4);meta['parts'].append(N)
# ---- buildings and addresses
B=B[ok].reset_index(drop=True);G=B.geometry.values;tr=shapely.STRtree(G)
a=g.read_parquet('a.parquet');mx=a.geometry.x.values,np.log(np.tan(np.pi/4+np.radians(a.geometry.y.values)/2))*6378137
def merc(lo,la):return np.array([lo*111319.4908,np.log(np.tan(np.pi/4+np.radians(la)/2))*6378137])
q0,q1=merc(-74.0165,40.6985),merc(-73.9575,40.8005);u=(q1-q0)/np.hypot(*(q1-q0));O=merc(-73.9857,40.7484);k=np.cos(np.radians(40.7495));dx,dy=(mx[0]*111319.4908-O[0])*k,(mx[1]-O[1])*k
P=shapely.points(dx*u[1]-dy*u[0],dx*u[0]+dy*u[1]);pi,bi=tr.query_nearest(P,max_distance=12,all_matches=False)
STR=collections.defaultdict(dict);cap=lambda s:re.sub(r"[A-Za-z']+",lambda m:m[0].capitalize(),s)
AB=dict(zip('W E N S ST AVE PL SQ BLVD RD LN TER PKWY DR CT'.split(),'West East North South Street Avenue Place Square Boulevard Road Lane Terrace Parkway Drive Court'.split()))
st=a.street.fillna('').values;nu=a.number.fillna('').values;pc=a.postcode.fillna('').values
for j,b in zip(pi,bi):
    if not nu[j] or not st[j]:continue
    s=cap(' '.join(AB.get(t.upper(),t) for t in st[j].split()));STR[s+('' if pc[j][:3] in('100','101','102') else ', '+({'112':'Brooklyn','111':'Queens','104':'Bronx','113':'Queens'}.get(pc[j][:3],'New Jersey')))].setdefault(nu[j],int(b))
poly=[]
for q in G:
    q=q if q.geom_type=='Polygon' else max(q.geoms,key=lambda t:t.area);c=np.round(np.array(shapely.simplify(q,.8).exterior.coords)[:-1]).astype(int);c=np.concatenate([c[:1],np.diff(c,axis=0)]);poly.append(c.ravel().tolist())
NM={'Citigroup Center':'Citigroup Center (601 Lexington)'}
js=lambda o,f:open(f'{OUT}/{f}','w').write(json.dumps(o,separators=(',',':'),ensure_ascii=False))
js({**meta,'top':[round(float(t),1) for t in B.top],'name':{str(j):NM.get(v,v) for j,v in enumerate(B.name) if isinstance(v,str)},'poly':poly},'buildings.json');js({s:[t for kv in v.items() for t in kv] for s,v in sorted(STR.items())},'streets.json')
print('streets',len(STR),'addresses',sum(map(len,STR.values())),list(STR)[:8],'names',B.name.notna().sum(),'buildings with an address',len({b for v in STR.values() for b in v.values()}))
