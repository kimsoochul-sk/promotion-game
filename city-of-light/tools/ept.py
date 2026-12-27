import json,sys,urllib.request,concurrent.futures as cf,os,io,numpy as np,laspy,time
S=sys.argv[1];D=int(sys.argv[2])
U='https://s3-us-west-2.amazonaws.com/usgs-lidar-public/NY_NewYorkCity/'
def get(p,t=4):
    for i in range(t):
        try:return urllib.request.urlopen(U+p,timeout=40).read()
        except Exception as e:
            if i==t-1:raise
            time.sleep(1+i)
B=[-8267099,4937860,-31153,-8204119,5000840,31827];L=B[3]-B[0]
# strip along Manhattan, in web mercator: axis from the Battery to 110th St, about 3 km wide each side
def merc(lo,la):return np.array([lo*111319.4908,np.log(np.tan(np.pi/4+np.radians(la)/2))*6378137])
a,b=merc(-74.0165,40.6985),merc(-73.9575,40.8005);ax=(b-a)/np.hypot(*(b-a));ln=np.hypot(*(b-a));W=2500
def inside(x,y,pad=0):
    dx,dy=x-a[0],y-a[1];s=dx*ax[0]+dy*ax[1];t=-dx*ax[1]+dy*ax[0];return(s>-900-pad)&(s<ln+pad)&(abs(t)<W+pad)
def box(k):
    d,x,y,z=map(int,k.split('-'));w=L/2**d;return B[0]+(x+.5)*w,B[1]+(y+.5)*w,B[2]+z*w,w
def want(k):
    x,y,z,w=box(k);return inside(x,y,w*.71) and z<900 and z+w>-60
H={};todo=['0-0-0-0'];seen=set()
with cf.ThreadPoolExecutor(24) as ex:
    while todo:
        nx=[]
        for r in ex.map(lambda k:json.loads(get('ept-hierarchy/'+k+'.json')),todo):
            for k,n in r.items():
                if int(k.split('-')[0])>D or not want(k):continue
                if n==-1:
                    if k not in seen:seen.add(k);nx.append(k)
                else:H[k]=n
        todo=nx
c={}
for k,n in H.items():d=int(k.split('-')[0]);q=c.setdefault(d,[0,0]);q[0]+=1;q[1]+=n
print('per level nodes,points',dict(sorted(c.items())),flush=True)
if len(sys.argv)<4:sys.exit()
def node(k):
    f=f'{S}/dl/laz/{k}.npy'
    if os.path.exists(f):return np.load(f)
    p=laspy.read(io.BytesIO(get('ept-data/'+k+'.laz')));x,y=np.array(p.x),np.array(p.y);m=inside(x,y)
    o=np.stack([x,y,np.array(p.z),p.intensity,p.classification,np.array(p.gps_time)/1e3 if 0 else np.array(p.gps_time)],1)[m];np.save(f,o);return o
t=time.time();dead=t+float(sys.argv[3]);out=[];ks=sorted(H,key=lambda k:int(k.split('-')[0]))
with cf.ThreadPoolExecutor(16) as ex:
    fs=[ex.submit(lambda k:node(k) if time.time()<dead else None,k) for k in ks];r=[f.result() for f in fs]
miss=sum(x is None for x in r);print('missing',miss,'secs',round(time.time()-t))
if not miss:
    P=np.concatenate(r);np.save(f'{S}/city/pts{D}.npy',P);print(P.shape,'z pct',np.percentile(P[:,2],[0,.1,1,50,99,99.9,100]).round(1));u,n=np.unique(P[:,4],return_counts=True);print('classes',dict(zip(u.astype(int).tolist(),n.tolist())));print('gps',np.percentile(P[:,5],[0,1,50,99,100]),'intensity',np.percentile(P[:,3],[1,50,99]))
