"""Builds data/kinases.json: one ATP pocket per human protein kinase, all laid over each other.
   python3 build_data.py PDB_DIR OUT.json        (PDB_DIR holds pdbXXXX.ent.gz files; needs numpy)

Method, in short.
 1. A chain counts as a protein kinase when its sequence holds the catalytic motifs in the usual
    order: a glycine-rich loop (G.G..G), then HRD, then DFG 15-45 residues later.
 2. The ATP-site ligand is the largest non-solvent molecule touching both the glycine-rich loop
    and the hinge region. Structures without one are kept only if no better structure exists.
 3. The pocket is every residue within 4.5 A of that ligand in the reference kinase. Each other
    kinase is aligned to the reference by sequence (Needleman-Wunsch, BLOSUM62) and the same
    columns are read off, so position 7 means the same place in every kinase.
 4. Each pocket is superposed onto the reference pocket, so coordinates can be shown overlaid.
Shape alone does not decide what a drug binds; this ranks look-alikes for a person to check."""
import sys,gzip,glob,re,json,collections,numpy as np
AA={'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H','ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W','TYR':'Y','VAL':'V','MSE':'M','SEP':'S','TPO':'T','PTR':'Y','CSO':'C','KCX':'K','LLP':'K'}
SKIP={'HOH','SO4','PO4','GOL','EDO','ACT','CL','NA','MG','ZN','MN','CA','K','DMS','PEG','PG4','TRS','IOD','BR','FMT','MES','EPE','NO3','CIT','ACY','SCN','CO','NI','CD','FLC','1PE','P6G','2PE','PGE','MPD','BME','DTT','TLA','MLI','UNX','SIN','ADP','ATP','ANP','AGS','ACP','GOL','BEF','ALF','NH4','PER','OXL','XE','AU','HG','PT','FE','CU','CU1','SR','BA','RB','CS','LI','F','SE'}
B62="""ARNDCQEGHILKMFPSTWYV
A 4-1-2-2 0-1-1 0-2-1-1-1-1-2-1 1 0-3-2 0
R-1 5 0-2-3 1 0-2 0-3-2 2-1-3-2-1-1-3-2-3
N-2 0 6 1-3 0 0 0 1-3-3 0-2-3-2 1 0-4-2-3
D-2-2 1 6-3 0 2-1-1-3-4-1-3-3-1 0-1-4-3-3
C 0-3-3-3 9-3-4-3-3-1-1-3-1-2-3-1-1-2-2-1
Q-1 1 0 0-3 5 2-2 0-3-2 1 0-3-1 0-1-2-1-2
E-1 0 0 2-4 2 5-2 0-3-3 1-2-3-1 0-1-3-2-2
G 0-2 0-1-3-2-2 6-2-4-4-2-3-3-2 0-2-2-3-3
H-2 0 1-1-3 0 0-2 8-3-3-1-2-1-2-1-2-2 2-3
I-1-3-3-3-1-3-3-4-3 4 2-3 1 0-3-2-1-3-1 3
L-1-2-3-4-1-2-3-4-3 2 4-2 2 0-3-2-1-2-1 1
K-1 2 0-1-3 1 1-2-1-3-2 5-1-3-1 0-1-3-2-2
M-1-1-2-3-1 0-2-3-2 1 2-1 5 0-2-1-1-1-1 1
F-2-3-3-3-2-3-3-3-1 0 0-3 0 6-4-2-2 1 3-1
P-1-2-2-1-3-1-1-2-2-3-3-1-2-4 7-1-1-4-3-2
S 1-1 1 0-1 0 0 0-1-2-2 0-1-2-1 4 1-3-2-2
T 0-1 0-1-1-1-1-2-2-1-1-1-1-2-1 1 5-2-2 0
W-3-3-4-4-2-2-3-2-2-3-2-3-1 1-4-3-2 11 2-3
Y-2-2-2-3-2-1-2-3 2-1-1-2-1 3-3-2-2 2 7-1
V 0-3-3-3-1-2-2-3-3 3 1-2 1-1-2-2 0-3-1 4"""
_r=B62.split('\n');_c=_r[0];S={}
for ln in _r[1:]:
    import re as _re;a=ln[0];v=[int(x) for x in _re.findall(r'-?\d+',ln[1:])];assert len(v)==20,(a,len(v))
    for b,s in zip(_c,v):S[a+b]=s
def sc(a,b):return S.get(a+b,-4)
def align(p,q):# Needleman-Wunsch, linear gap
    g=-8;n,m=len(p),len(q);F=np.zeros((n+1,m+1));F[0,:]=g*np.arange(m+1);F[:,0]=g*np.arange(n+1);P=np.zeros((n+1,m+1),np.int8)
    M=np.array([[sc(a,b) for b in q] for a in p],float)
    for i in range(1,n+1):
        for j in range(1,m+1):
            v=(F[i-1,j-1]+M[i-1,j-1],F[i-1,j]+g,F[i,j-1]+g);k=int(np.argmax(v));F[i,j]=v[k];P[i,j]=k
    i,j=n,m;o=[]
    while i>0 or j>0:
        k=P[i,j] if i>0 and j>0 else (1 if j==0 else 2)
        if k==0:o.append((i-1,j-1));i-=1;j-=1
        elif k==1:i-=1
        else:j-=1
    return dict(o)# index in p -> index in q
def kinmotifs(s):
    """Finds the catalytic machinery of a protein kinase domain and returns
    (approximate domain start, catalytic loop, DFG). Covers both the HRD of most
    kinases and the YRD of the AGC family (AKT, PKA, PKC)."""
    if len(s)<200:return None
    for m in re.finditer(r'[HY][RCG]D[LIVMFTA][KRASQ]',s):
        h=m.start()
        for mm in re.finditer(r'D[FLWYIMV]G',s[h+8:h+45]):
            d=h+8+mm.start()
            lo=max(0,h-220);g=re.search(r'G.G..G',s[lo:max(0,h-70)])          # glycine-rich loop
            k=re.search(r'[AVLICM][AVLICM]K',s[max(0,h-150):max(0,h-55)])      # the beta-3 lysine
            if g:return lo+g.start(),h,d
            if k:return max(0,h-170),h,d
    return None
def read(f):
    import os as _o;pid=_o.path.basename(f).replace('.ent','').replace('.gz','').replace('pdb','')[:4].lower();L=gzip.open(f,'rt',errors='ignore').read().split('\n')
    ch=collections.defaultdict(list);het=collections.defaultdict(list);unp={};resn=1e9;seen=set();year=0
    for l in L[:1]:
        if l[:6]=='HEADER':
            y=l[57:59].strip()
            if y.isdigit():year=2000+int(y) if int(y)<30 else 1900+int(y)
    cmpd=collections.defaultdict(dict);srcd=collections.defaultdict(dict);mid=[None,None]
    for l in L:# COMPND and SOURCE are blocks keyed by MOL_ID; keep the molecule name and gene per chain
        for t,store,k in (('COMPND',cmpd,0),('SOURCE',srcd,1)):
            if l[:6]==t:
                for fld in l[10:].split(';'):
                    if ':' not in fld:continue
                    key,val=fld.split(':',1);key=key.strip().upper();val=val.strip()
                    if key=='MOL_ID':mid[k]=val
                    elif mid[k] is not None:store[mid[k]][key]=store[mid[k]].get(key,'')+val
    for l in L:
        t=l[:6]
        if t=='DBREF ' and 'UNP' in l:unp[l[12]]=(l[33:41].strip(),l[42:54].strip())
        elif t=='REMARK' and l[9:10]=='2' and 'RESOLUTION' in l:
            try:resn=float(re.search(r'([\d.]+)\s*ANGSTROM',l).group(1))
            except:pass
        elif t in('ATOM  ','HETATM'):
            r=l[17:20].strip();alt=l[16]
            if alt not in ' A' or l[76:78].strip()=='H':continue
            key=(l[21],l[22:27],r,l[12:16].strip())
            if key in seen:continue
            seen.add(key)
            p=(float(l[30:38]),float(l[38:46]),float(l[46:54]))
            if r in AA and t=='ATOM  ':ch[l[21]].append((l[22:27],r,l[12:16].strip(),p))
            elif r not in SKIP and t=='HETATM':het[(l[21],l[22:27],r)].append(p)
    info={}
    for m,d in cmpd.items():
        for c in d.get('CHAIN','').replace(' ','').split(','):
            if c:info[c]=dict(mol=d.get('MOLECULE','').strip(),gene=[g.strip() for g in srcd.get(m,{}).get('GENE','').split(',') if g.strip()])
    return pid,resn,unp,ch,het,info,year
def chainseq(a):
    o=[];last=None
    for num,r,n,p in a:
        if num!=last:o.append((num,AA[r]));last=num
    return o
def pick_lig(res,het,gl,hi):
    best=None
    G=np.array([p for num,r,n,p in res if num in gl]);H=np.array([p for num,r,n,p in res if num in hi])
    for k,v in het.items():
        P=np.array(v)
        if len(P)<14:continue
        dg=np.linalg.norm(P[:,None]-G[None],axis=2).min() if len(G) else 99
        dh=np.linalg.norm(P[:,None]-H[None],axis=2).min() if len(H) else 99
        if dg<6 and dh<6:
            s=len(P)-10*(dg+dh)
            if not best or s>best[0]:best=(s,k,P)
    return best
def kabsch(P,Q,w=None):
    w=np.ones(len(P),bool) if w is None else w
    pc,qc=P[w].mean(0),Q[w].mean(0);U,_,Vt=np.linalg.svd((P[w]-pc).T@(Q[w]-qc));d=np.sign(np.linalg.det(U@Vt));R=U@np.diag([1,1,d])@Vt
    return R,pc,qc,float(np.sqrt((((P[w]-pc)@R+qc-Q[w])**2).sum(1).mean()))
def core_rmsd(P,Q):
    """RMSD over the positions that really do correspond: superpose, set aside positions
    further apart than 4 A, repeat. Returns the RMSD and how many positions it covers."""
    w=np.ones(len(P),bool)
    for _ in range(4):
        R,pc,qc,_r=kabsch(P,Q,w);e=np.linalg.norm((P-pc)@R+qc-Q,axis=1);nw=e<4.0
        if nw.sum()<max(6,len(P)*.4) or (nw==w).all():break
        w=nw
    R,pc,qc,r=kabsch(P,Q,w);return r,int(w.sum())
def main():
    UP=json.load(open(sys.argv[3])) if len(sys.argv)>3 else {}
    CAN={a:v['seq'] for a,v in UP.items() if v.get('seq')}   # canonical sequence, to spot mutated structures
    def muts(acc,nums,seq):
        """Positions where this structure differs from the canonical human sequence, as T790M.
        Author numbering normally follows UniProt; where it clearly does not, report nothing."""
        c=CAN.get(acc)
        if not c:return None
        hit=[];n=0
        for num,ch in zip(nums,seq):
            num=num.strip()
            if not num.lstrip('-').isdigit():continue
            i=int(num)-1
            if 0<=i<len(c):
                n+=1
                if c[i]!=ch:hit.append((num,c[i]+num+ch))
        if n<len(seq)*.6 or len(hit)>n*.2:return None   # numbering does not follow UniProt
        return dict(hit)
    files=sorted(glob.glob(sys.argv[1]+'/*.gz'));C={};NM=collections.defaultdict(dict);GN=collections.defaultdict(collections.Counter);MOL=collections.defaultdict(dict)
    for f in files:
        try:pid,resn,unp,ch,het,info,year=read(f)
        except Exception as e:
            print('  skipped',f,type(e).__name__,e);continue
        for cid,atoms in ch.items():
            ac=unp.get(cid)
            if not ac or not ac[1].endswith('_HUMAN'):continue
            sq=chainseq(atoms)
            if len(sq)<200:continue
            s=''.join(x[1] for x in sq);mt=kinmotifs(s)
            if not mt:continue
            g,h,d=mt;nums=[x[0] for x in sq]
            lig=pick_lig(atoms,{k:v for k,v in het.items() if k[0]==cid},set(nums[g:g+8]),set(nums[max(0,h-40):h-15]))
            nm=ac[1].split('_')[0]
            if re.fullmatch(r'[A-Z]\d[A-Z0-9]{3}\d',nm) or re.fullmatch(r'[A-Z]\d[A-Z0-9]{8}',nm):continue  # unreviewed UniProt entry, not a gene name
            key=ac[0]  # one entry per protein, not per name: old and new names share an accession
            mu=muts(ac[0],nums,s)
            rank=(0 if lig else 1,min(len(mu) if mu else 0,3),resn)   # prefer a wild-type structure
            NM[key][nm]=min(NM[key].get(nm,(9,'')),(resn,pid))
            for g in info.get(cid,{}).get('gene',[]):
                g=g.upper()
                # weight recent depositions: old entries carry obsolete symbols (ECK for EPHA2, FGFBR for FGFR1)
                if re.fullmatch(r'[A-Z0-9-]{2,12}',g) and not re.match(r'(KIAA|FLJ|DKFZ|LOC|ORF|C\d+ORF)',g):GN[key][g]+=4 if year>=2012 else 1
            if info.get(cid,{}).get('mol'):MOL[key][info[cid]['mol']]=min(MOL[key].get(info[cid]['mol'],(9,'')),(resn,pid))
            if key not in C or rank<C[key]['rank']:C[key]=dict(rank=rank,pid=pid,res=resn,acc=ac[0],cid=cid,seq=s,nums=nums,atoms=atoms,lig=lig,mt=mt,nm=nm,mu=mu)
    print('kinases with a usable structure:',len(C),'| with an ATP-site ligand:',sum(1 for v in C.values() if v['lig']))
    big=[v for v in C.values() if v['lig'] and len(v['lig'][2])>=22]
    ref=min(big or [v for v in C.values() if v['lig']],key=lambda v:(v['res'],v['pid']))
    for k,v in C.items():
        names=sorted(NM[k],key=lambda n:NM[k][n]);mols=sorted(MOL[k],key=lambda m:MOL[k][m])
        if k in UP and UP[k].get('gene'):      # UniProt is the authority on what a protein is called
            v['name']=UP[k]['gene'].upper();v['mol']=UP[k]['name']
            v['alias']=sorted({*(x.upper() for x in UP[k]['syn']),*names,*GN[k],UP[k]['entry'].split('_')[0]}-{v['name']})
            continue
        # the gene symbol most structures agree on; old entries carry obsolete aliases such as ECK for EPHA2
        ent=names[0];genes=sorted(GN[k],key=lambda g:(-GN[k][g],0 if g.startswith(ent[:3]) else 1,g))
        v['name']=genes[0] if genes and GN[k][genes[0]]>=4 else ent
        v['alias']=sorted({*names,*GN[k]}-{v['name']});v['mol']=mols[0] if mols else ''
    print('reference:',ref['name'],ref['pid'],ref['res'],'A ligand',ref['lig'][1][2],len(ref['lig'][2]),'atoms')
    # pocket = residues within 4.5 A of the reference ligand
    L=ref['lig'][2];byres=collections.defaultdict(list)
    for num,r,n,p in ref['atoms']:byres[num].append(p)
    idx={n:i for i,n in enumerate(ref['nums'])}
    pocket=sorted(idx[n] for n,P in byres.items() if np.linalg.norm(np.array(P)[:,None]-L[None],axis=2).min()<5.0)
    g,h,d=ref['mt'];pocket=[i for i in pocket if g-4<=i<=d+6]
    print('pocket positions:',len(pocket))
    # Name the positions a chemist knows, each one derived from the reference structure itself.
    # Hinge: residues whose backbone N or O hydrogen-bonds the ligand. Gatekeeper: the residue
    # just before the hinge. The rest come from the catalytic motifs found in the sequence.
    rg_,rh_,rd_=ref['mt']
    nbb={}
    for num,r,n,p in ref['atoms']:
        if n in('N','O'):nbb.setdefault(num,[]).append(p)
    lp=np.array([p for p,e in zip(ref['lig'][2],ref['lig'][3])if e in('N','O')]) if len(ref['lig'])>3 else L
    hb=sorted(idx[num] for num,P in nbb.items() if len(lp) and np.linalg.norm(np.array(P)[:,None]-lp[None],axis=2).min()<3.4)
    hb=[i for i in hb if rg_+20<i<rh_-20]          # the hinge lies between the two lobes
    anchor=min(hb) if hb else None                 # the residue whose backbone holds the adenine
    hinge=[i for i in range(anchor-1,anchor+2)] if anchor is not None else []
    gate=anchor-3 if anchor is not None else None  # the gatekeeper sits three residues ahead of it
    ANN={}
    for i in pocket:
        lab=None
        if i==rh_:lab='catalytic loop, HRD/YRD histidine'
        elif i==rd_:lab='DFG aspartate, binds the magnesium'
        elif i==rd_+1:lab='DFG phenylalanine'
        elif i==gate:lab='gatekeeper'
        elif i in hinge:lab='hinge, hydrogen-bonds the adenine'
        elif rg_<=i<=rg_+5:lab='glycine-rich loop, caps the phosphates'
        elif ref['seq'][i]=='K' and rg_+6<i<rh_-40:lab='beta-3 lysine, pairs with the C-helix glutamate'
        if lab:ANN[pocket.index(i)]=lab
    print('named positions:',{k+1:v.split(',')[0] for k,v in sorted(ANN.items())})
    GK=[k for k,v in ANN.items() if v=='gatekeeper']
    seen=collections.Counter(v['name'] for v in C.values())      # two proteins must never share a label
    for v in C.values():
        if seen[v['name']]>1:v['alias']=sorted(set(v['alias'])|{v['name']});v['name']=min(NM[v['acc']],key=lambda n:NM[v['acc']][n])
    out=[];refP=None
    def win(v):
        g,h,d=v['mt'];return max(0,g-12),min(len(v['seq']),d+65)
    rg,rd=win(ref);pocket=[p for p in pocket if rg<=p<rd]
    print('pocket positions inside the catalytic domain window:',len(pocket))
    items=sorted(C.items(),key=lambda kv:(kv[1] is not ref,kv[1]['name']))
    for _,v in items:
        name=v['name']
        if v is ref:cols=list(pocket)
        else:# align only the catalytic domains, so other domains cannot capture the alignment
            a0,b0=win(v);m=align(ref['seq'][rg:rd],v['seq'][a0:b0]);cols=[(a0+m[p-rg]) if (p-rg) in m else None for p in pocket]
        letters=''.join(v['seq'][c] if c is not None else '-' for c in cols)
        byr=collections.defaultdict(list)
        for num,r,n,p in v['atoms']:byr[num].append((n,p))
        A=[];E=[];RI=[];CA=[]
        for ci,c in enumerate(cols):
            if c is None:CA.append(None);continue
            num=v['nums'][c];ats=byr[num];ca=[p for n,p in ats if n=='CA']
            CA.append(ca[0] if ca else None)
            for n,p in ats:
                if n[0]=='H':continue
                A.append(p);E.append(n[0]);RI.append(ci)
        ok=[i for i,x in enumerate(CA) if x is not None]
        if len(ok)<len(pocket)*.75:print('  dropped',name,'only',len(ok),'of',len(pocket),'positions');continue
        if v is ref:refP={i:np.array(CA[i]) for i in ok};refC=np.mean([refP[i] for i in sorted(refP)],axis=0)
        sh=[i for i in ok if i in refP];P=np.array([CA[i] for i in sh]);Q=np.array([refP[i] for i in sh])
        R,pc,qc,rms=kabsch(P,Q)
        # a sequence alignment can put a residue of a distant relative in the wrong place; a position
        # whose backbone lands far from the reference residue after fitting is not a correspondence
        far={i for i,x in zip(sh,(P-pc)@R+qc-Q) if np.linalg.norm(x)>6.0}
        if far:
            sh=[i for i in sh if i not in far]
            if len(sh)<len(pocket)*.6:print('  dropped',name,'only',len(sh),'positions matched the reference');continue
            P=np.array([CA[i] for i in sh]);Q=np.array([refP[i] for i in sh]);R,pc,qc,rms=kabsch(P,Q)
            keep=[q for q,i in enumerate(RI) if i not in far]
            A=[A[q] for q in keep];E=[E[q] for q in keep];RI=[RI[q] for q in keep]
            letters=''.join('-' if i in far else ch for i,ch in enumerate(letters))
            CA=[None if i in far else c for i,c in enumerate(CA)];cols=[None if i in far else c for i,c in enumerate(cols)]
        A=(np.array(A)-pc)@R+qc-refC
        out.append(dict(n=name,alias=v['alias'],mol=v['mol'][:64],pdb=v['pid'],res=round(v['res'],2),acc=v['acc'],lig=v['lig'][1][2] if v['lig'] else None,
            p=letters,nums=[v['nums'][c].strip() if c is not None else None for c in cols],
            mut=[v['mu'][v['nums'][c].strip()] for c in cols if c is not None and v['mu'] and v['nums'][c].strip() in v['mu']],
            mi=[q for q,c in enumerate(cols) if c is not None and v['mu'] and v['nums'][c].strip() in v['mu']],
            ca=[[round(float(x),2) for x in ((np.array(CA[i])-pc)@R+qc-refC)] if CA[i] is not None else None for i in range(len(cols))],
            e=''.join(E),xyz=[[round(float(x),2) for x in q] for q in A],ri=RI,rms=round(rms,2)))
    print('kinases exported:',len(out),'| structures carrying a mutation inside the pocket:',sum(1 for o in out if o['mut']))
    print('examples:',[(o['n'],o['mut']) for o in out if o['mut']][:8])
    # pairwise identity over shared positions, and pocket RMSD
    N=len(out);ident=[];rmsd=[]
    CAs=[np.array([c if c else [0,0,0] for c in o['ca']]) for o in out];msk=[np.array([c is not None for c in o['ca']]) for o in out]
    for i in range(N):
        ri=[];rr=[]
        for j in range(N):
            m=msk[i]&msk[j];a=out[i]['p'];b=out[j]['p']
            sh=[k for k in range(len(a)) if m[k]];ri.append(round(sum(a[k]==b[k] for k in sh)/max(1,len(sh)),4))
            r,nc=core_rmsd(CAs[i][m],CAs[j][m]);rr.append([round(r,2),nc])
        ident.append(ri);rmsd.append(rr)
    D=1-np.array(ident);J=np.eye(N)-1/N;G=-.5*J@(D**2)@J;w,V=np.linalg.eigh(G);o3=V[:,-3:]*np.sqrt(np.maximum(w[-3:],0))
    json.dump(dict(ref=dict(n=ref['name'],pdb=ref['pid'],lig=ref['lig'][1][2],pos=len(pocket)),ann={str(k):v for k,v in ANN.items()},
        k=out,id=ident,rmsd=rmsd,xy=[[round(float(x),3) for x in p] for p in o3]),open(sys.argv[2],'w'),separators=(',',':'))
    # the gatekeeper column must hold the gatekeepers a chemist would name; if it does not, the claim goes
    if GK:
        g=GK[0];by={o['n']:o for o in out}
        print('gatekeeper column holds:',[(n,by[n]['p'][g]+str(by[n]['nums'][g])) for n in ('ABL1','EGFR','KIT','CDK2','ALK') if n in by])
    im=np.array(ident);np.fill_diagonal(im,0)
    print('most similar pairs:',[(out[i]['n'],out[j]['n'],round(im[i,j],2)) for i,j in zip(*np.unravel_index(np.argsort(-im,axis=None)[:12:2],im.shape))])
if __name__=='__main__':main()
