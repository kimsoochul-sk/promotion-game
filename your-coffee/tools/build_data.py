"""Makes data/receptor.json from two Protein Data Bank entries.
   python3 build_data.py 5mzp.pdb 2ydo.pdb OUT.json
5MZP: human A2A adenosine receptor with caffeine, 2.1 angstrom. 2YDO: the same receptor with adenosine, 3.0 angstrom."""
import sys,json,numpy as np
def read(f):
    A=[];H=[]
    for l in open(f):
        if l[:6] in('ATOM  ','HETATM'):A.append(dict(het=l[0]=='H',n=l[12:16].strip(),alt=l[16],r=l[17:20].strip(),c=l[21],i=int(l[22:26]),p=np.array([float(l[30:38]),float(l[38:46]),float(l[46:54])]),occ=float(l[54:60]),e=l[76:78].strip()))
        if l[:5]=='HELIX':H.append((int(l[21:25]),int(l[33:37])))
    return A,H
a,H=read(sys.argv[1]);b,_=read(sys.argv[2])
cf={}
for x in a:
    if x['r']=='CFF':cf.setdefault((x['i'],x['alt']),[]).append(x)
print({k:(len(v),v[0]['occ']) for k,v in cf.items()})
rec=lambda A:[x for x in A if not x['het'] and 1<=x['i']<=317 and x['alt'] in' A' and x['e']!='H']
ra,rb=rec(a),rec(b);ca={x['i']:x['p'] for x in ra if x['n']=='CA'};cb={x['i']:x['p'] for x in rb if x['n']=='CA'}
k=sorted(set(ca)&set(cb));P=np.array([cb[i] for i in k]);Q=np.array([ca[i] for i in k]);w=np.ones(len(k),bool)
for _ in range(6): # superpose, dropping loops that differ
    p0,q0=P[w].mean(0),Q[w].mean(0);U,_s,Vt=np.linalg.svd((P[w]-p0).T@(Q[w]-q0));d=np.sign(np.linalg.det(U@Vt));R=U@np.diag([1,1,d])@Vt;e=np.linalg.norm((P-p0)@R+q0-Q,axis=1);w=e<2.5
print('superposed on',w.sum(),'of',len(k),'CA, rmsd %.2f A'%np.sqrt((e[w]**2).mean()))
pocket=lambda L,A,c:sorted({x['i'] for x in A if min(np.linalg.norm(x['p']-y['p']) for y in L)<c})
for q,L in cf.items():print('caffeine',q,'touches',[(i,next(x['r'] for x in ra if x['i']==i)) for i in pocket(L,ra,4)])
main=max(cf.items(),key=lambda t:(len(pocket(t[1],ra,4)),t[1][0]['occ']))[1]
ad=[x for x in b if x['r']=='ADN'];A2=[{**x,'p':(x['p']-p0)@R+q0} for x in b if not x['het']];
for x in ad:x['p']=(x['p']-p0)@R+q0
c=lambda L:np.mean([x['p'] for x in L],0);print('caffeine to adenosine centres %.1f A'%np.linalg.norm(c(main)-c(ad)))
# stand the receptor up: helix bundle axis vertical, outside of the cell on top
X=np.array(list(ca.values()));mid=X.mean(0);ax=np.zeros(3)
hx=[(s,min(t,317)) for s,t in H if s<317 and t<=317 and t-s>14]
for s,t in hx:
    q=np.array([ca[i] for i in range(s,t+1) if i in ca]);v=np.linalg.svd(q-q.mean(0))[2][0];v=v if v@(c(main)-mid)>0 else -v;ax+=v
y=ax/np.linalg.norm(ax);u=c(main)-mid;u-=u@y*y;z=u/np.linalg.norm(u);x_=np.cross(y,z);M=np.stack([x_,y,z]);T=lambda p:[round(float(v),2) for v in M@(p-mid)]
def bonds(L):
    r={'C':.76,'N':.71,'O':.66,'S':1.05};return[[i,j] for i in range(len(L)) for j in range(i) if np.linalg.norm(L[i]['p']-L[j]['p'])<r[L[i]['e']]+r[L[j]['e']]+.3]
mol=lambda L:{'e':''.join(x['e'] for x in L),'p':[T(x['p']) for x in L],'b':bonds(L)}
rA2=rec(A2);k1,k2=set(pocket(main,ra,4.2)),set(pocket(ad,rA2,4.2));L=[x for x in ra if x['i'] in k1];L2=[x for x in rA2 if x['i'] in k2]
def hb(lig,A):
    o=[]
    for x in lig:
        for y_ in A:
            d=np.linalg.norm(x['p']-y_['p'])
            if x['e'] in'NO' and y_['e'] in'NO' and d<3.4 and y_['n'] not in('N','O'):o.append([T(x['p']),T(y_['p']),round(float(d),2),f"{y_['r']} {y_['i']}"]);print('  polar contact',x['n'],y_['r'],y_['i'],y_['n'],round(float(d),2))
    return o
print('caffeine:');h1=hb(main,ra);print('adenosine:');h2=hb(ad,rA2)
i=sorted(ca);he=set(j for s,t in H if t<=317 for j in range(s,t+1))
json.dump({'ca':[[j,int(j in he),*T(ca[j])] for j in i],'atoms':[T(x['p']) for x in ra],'caf':{**mol(main),'hb':h1},'ado':{**mol(ad),'hb':h2},'pc':{**mol(L),'res':sorted({f"{x['r']} {x['i']}" for x in L})},'pa':{**mol(L2),'res':sorted({f"{x['r']} {x['i']}" for x in L2})}},open(sys.argv[3],'w'),separators=(',',':'))
Y=np.array([T(p) for p in X]);print('size nm',((Y.max(0)-Y.min(0))/10).round(1),'ligand at',T(c(main)),'helices',hx,'atoms',len(ra));E=np.array([x['p'] for x in main]);print('caffeine length nm',max(np.linalg.norm(p-q) for p in E for q in E)/10)
