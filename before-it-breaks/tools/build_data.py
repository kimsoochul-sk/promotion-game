"""Trains the prediction model and writes data/engines.json.
   python3 build_data.py CMAPSS_FOLDER OUT.json      (needs numpy, pandas, scikit-learn)
Input: train_FD001.txt from NASA's Turbofan Engine Degradation Simulation Data Set (Saxena and Goebel, 2008).
Every engine is scored by a model that was trained without it (5 folds, split by engine)."""
import os,sys,json,multiprocessing
os.environ['OMP_NUM_THREADS']='1'
import numpy as np,pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import KFold
from concurrent.futures import ProcessPoolExecutor
CAP=125
def feats(d,S):
    o=[d.cycle]
    g=d.groupby('unit')
    for s in S:
        x=g[s];m5=x.transform(lambda v:v.rolling(5,1).mean());m20=x.transform(lambda v:v.rolling(20,1).mean());base=x.transform(lambda v:v.expanding().mean().where(v.expanding().count()<=20).ffill())
        o+=[m5,m20,m20-base,m5-m20]
    return np.column_stack(o)
def fold(a):
    X,y,tr,te=a
    return te,np.mean([HistGradientBoostingRegressor(max_iter=250,learning_rate=.04,max_leaf_nodes=15,min_samples_leaf=60,l2_regularization=5,max_features=.4,random_state=k).fit(X[tr],y[tr]).predict(X[te]) for k in range(3)],0)
if __name__=='__main__':
    n=['unit','cycle','o1','o2','o3']+[f's{i}' for i in range(1,22)]
    d=pd.read_csv(sys.argv[1]+'/train_FD001.txt',sep=r'\s+',header=None,names=n);life=d.groupby('unit').cycle.transform('max');rul=life-d.cycle
    S=[s for s in n[5:] if d[s].std()>1e-6 and d[s].nunique()>2];print(len(d),'flights',d.unit.nunique(),'engines, life',life.min(),life.max(),'sensors used',S)
    X=feats(d,S);y=np.minimum(rul,CAP).to_numpy(float);units=d.unit.unique();u=d.unit.to_numpy();P=np.zeros(len(d))
    jobs=[(X,y,np.isin(u,units[a]),np.isin(u,units[b])) for a,b in KFold(5,shuffle=True,random_state=7).split(units)]
    with ProcessPoolExecutor(4,mp_context=multiprocessing.get_context('spawn')) as ex:
        for te,p in ex.map(fold,jobs):P[te]=p
    P=pd.Series(P).groupby(d.unit).transform(lambda v:v.rolling(3,1).mean()).to_numpy()
    e=P-y;print('error, flights: all %.1f, last 50 %.1f, last 20 %.1f'%tuple(np.sqrt((e[m]**2).mean()) for m in(rul>=0,rul<50,rul<20)))
    # shown in the game: temperatures in F, pressure in psia, cooling air in lb/s
    show={'t24':d.s2-459.67,'t30':d.s3-459.67,'t50':d.s4-459.67,'ps30':d.s11,'w31':d.s20,'bpr':d.s15};dp={'t24':2,'t30':1,'t50':1,'ps30':2,'w31':2,'bpr':4};R={}
    for k,v in show.items():
        h,f=v[d.cycle<=30],v[rul<5];R[k]={'ok':float(h.mean()),'sd':float(h.std()),'end':float(f.mean()),'dp':dp[k]};print(k,{a:round(b,3) for a,b in R[k].items()})
    out=[]
    for q in units:
        m=u==q;r={k:[int(round(z*10**dp[k])) for z in v[m]] for k,v in show.items()}
        for k in r:r[k]=[r[k][0]]+np.diff(r[k]).tolist()
        r['p']=[int(round(z)) for z in P[m]];out.append(r)
    json.dump({'ref':R,'engines':out},open(sys.argv[2],'w'),separators=(',',':'))
