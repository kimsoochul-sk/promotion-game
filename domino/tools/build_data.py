"""Builds data/econ.json for the Supply Chain Domino page.

Source: the Bureau of Economic Analysis Input-Output accounts, 2017 detail level, as published in
AllTablesSUP.zip (apps.bea.gov). Two tables are read:

  IxI_TR_2017_PRO_DET.xlsx   industry-by-industry TOTAL requirements. This is BEA's own published
                             Leontief inverse, (I-A)^-1: output of industry i required per dollar
                             of final demand for industry j.
  Use_SUT_Framework_2017_DET.xlsx  the use table in millions of dollars, read here only for each
                             industry's total output.

From those two, everything else follows by standard, named method and nothing is estimated:

  A = I - T^-1              direct requirements. Recovered by inverting BEA's published inverse;
                            the build checks that sum_k A^k reproduces T to 1e-9.
  Z = A diag(x)             interindustry flows in dollars.
  B = diag(x)^-1 Z          allocation coefficients: the share of i's output that goes to j.
  G = (I - B)^-1            the Ghosh inverse, the supply-driven counterpart of the Leontief one.

A is the DEMAND direction: stop buying from an industry and its suppliers lose work.
B is the SUPPLY direction: stop an industry producing and its customers lose their input.
The page runs both, round by round, and says which it is showing.

    python3 build_data.py <AllTablesSUP.zip> ../data
"""
import sys,os,io,json,zipfile,numpy as np,openpyxl

def sheet(z,name,member):
    with z.open(member) as f:d=f.read()
    w=openpyxl.load_workbook(io.BytesIO(d),read_only=True,data_only=True)
    R=list(w[name].iter_rows(values_only=True));w.close();return R

def main():
    zp,out=sys.argv[1],sys.argv[2];z=zipfile.ZipFile(zp)
    base=next(n for n in z.namelist() if n.endswith('IxI_TR_2017_PRO_DET.xlsx'))[:-len('IxI_TR_2017_PRO_DET.xlsx')]
    R=sheet(z,'2017',base+'IxI_TR_2017_PRO_DET.xlsx')
    codes=[str(c).strip() for c in R[4][2:] if c]
    rows=[r for r in R[5:] if r[0] and str(r[0]).strip() in set(codes)]
    assert [str(r[0]).strip() for r in rows]==codes,'total-requirements table is not square'
    name={str(r[0]).strip():str(r[1]).strip() for r in rows}
    T=np.array([[float(v) if isinstance(v,(int,float)) else 0. for v in r[2:2+len(codes)]] for r in rows])
    print(f'BEA total requirements: {T.shape[0]} industries')
    # the sector each industry belongs to, from the workbook's own hierarchy sheet
    H=sheet(z,'NAICS Codes',base+'IxI_TR_2017_PRO_DET.xlsx');sec={};cur=None
    for r in H[5:]:
        a,b,c,d=[str(v).strip() if v is not None else '' for v in r[:4]]
        if a and b:cur=b.title()
        if d:sec[d]=cur
    # industry output, for dollars and for the allocation matrix
    U=sheet(z,'2017',base+'Use_SUT_Framework_2017_DET.xlsx')
    ucodes=[str(c).strip() for c in U[5][2:] if c]
    orow=next(r for r in U if r[1] and str(r[1]).strip().lower().startswith('total industry output'))
    out_by={c:float(v) for c,v in zip(ucodes,orow[2:2+len(ucodes)]) if isinstance(v,(int,float))}
    keep=[i for i,c in enumerate(codes) if out_by.get(c,0)>0]
    drop=[name[codes[i]] for i in range(len(codes)) if i not in set(keep)]
    if drop:print('dropped, no output in the use table:',drop)
    C=[codes[i] for i in keep];T=T[np.ix_(keep,keep)];x=np.array([out_by[c] for c in C]);n=len(C)
    A=np.eye(n)-np.linalg.inv(T);A[np.abs(A)<1e-12]=0
    S=np.eye(n);P=np.eye(n)
    for _ in range(80):P=P@A;S=S+P
    err=np.abs(S-T).max()
    print(f'check: sum of rounds vs BEA published inverse, worst cell {err:.2e}')
    assert err<1e-9,'round decomposition does not reproduce the published table'
    Z=A*x;B=Z/x[:,None];G=np.linalg.inv(np.eye(n)-B)
    print(f'interindustry flows ${Z.sum()/1e6:.1f}T of ${x.sum()/1e6:.1f}T total output')
    # sparse edges. the cut is reported, not hidden
    THR,RNDS=3e-6,12
    def sparse(M,thr):
        e=[];lost=0.
        for j in range(n):
            col=M[:,j];idx=np.where(col>=thr)[0]
            lost+=col[col>0].sum()-col[idx].sum()
            e.append([[int(i),float(f'{col[i]:.3e}')] for i in idx[np.argsort(-col[idx])]])
        return e,lost
    EA,la=sparse(A,THR)           # columns: who industry j buys from
    EB,lb=sparse(B.T,THR)         # columns: who industry j sells to
    print(f'edges kept: {sum(len(c) for c in EA)} buy-side, {sum(len(c) for c in EB)} sell-side; '
          f'coefficient mass below the {THR:g} cut: {la/A[A>0].sum()*100:.2f}% / {lb/B[B>0].sum()*100:.2f}%')
    # how far the page's own arithmetic lands from the full-matrix answer, worst case over every industry
    def gap(M,exact,axis):
        Mt=np.where(M>=THR,M,0);P=np.eye(n);Sm=np.zeros((n,n))
        for _ in range(RNDS):P=P@Mt;Sm=Sm+P
        e=np.abs(Sm.sum(axis)-exact)/np.maximum(exact,.05);return float(e.max()*100),float(np.median(e)*100)
    gu=gap(A,(T-np.eye(n)).sum(0),0);gd=gap(B,(G-np.eye(n)).sum(1),1)
    print(f'page vs full matrix after {RNDS} rounds: demand worst {gu[0]:.2f}% median {gu[1]:.2f}%, '
          f'supply worst {gd[0]:.2f}% median {gd[1]:.2f}%')
    assert gu[0]<1 and gd[0]<2,'the sparse copy drifts too far from the full tables'
    inter=B.sum(1)                # share of output sold to other industries, not to final demand
    trade=[bool(c[:2] in ('42','44','45','4A') or c.startswith('4200')) for c in C]
    ind=[dict(c=C[i],n=name[C[i]],s=sec.get(C[i],'Other'),x=round(float(x[i]),1),
              im=round(float(inter[i]),4),tr=1 if trade[i] else 0,
              up=round(float(T[:,i].sum()-1),4),    # demand multiplier, BEA's own column sum
              dn=round(float(G[i].sum()-1),4))      # forward linkage, Ghosh row sum
         for i in range(n)]
    big=sorted(ind,key=lambda d:-d['dn'])[:5]
    print('furthest-reaching industries (Ghosh row sum):',[(d['n'][:32],d['dn']) for d in big])
    os.makedirs(out,exist_ok=True)
    json.dump(dict(ind=ind,buy=EA,sell=EB,year=2017,src='BEA Input-Output accounts, 2017 detail',
                   thr=THR,rounds=RNDS,cut=[round(la/A[A>0].sum()*100,2),round(lb/B[B>0].sum()*100,2)],
                   gap=[round(gu[0],2),round(gu[1],2),round(gd[0],2),round(gd[1],2)],
                   flows=round(float(Z.sum()/1e6),1),out=round(float(x.sum()/1e6),1),check=float(f'{err:.1e}')),
              open(out+'/econ.json','w'),separators=(',',':'))
    print(out+'/econ.json',round(os.path.getsize(out+'/econ.json')/1e6,2),'MB')
if __name__=='__main__':main()
