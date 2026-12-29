"""Builds data/food.json and data/molecules.json for the Food X-Ray page.

Everything about a product - its name, brand, ingredient statement, serving size and nutrient
panel - comes from the USDA FoodData Central branded foods dataset, which is label data supplied
by the manufacturers. Nothing about the product is estimated here.

Two things are NOT label data and are marked as such wherever they appear:
  * what an ingredient is for, from the hand-built table in ingredients.py;
  * the 3D shape of a molecule, built with RDKit (ETKDG then MMFF94) rather than measured.

    python3 build_data.py <FoodData_Central_branded_food_csv_*.zip> ../data

US labelling law (21 CFR 101.4) requires ingredients in descending order of weight, and allows
ingredients at 2% or less to be grouped after a marker. That gives real ordering information and a
real 2% bound, and nothing more: the parser keeps exactly those two facts and invents no amounts.
"""
import sys,os,re,json,csv,io,zipfile,collections
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ingredients import ING,ALIAS,ROLES

CATS={'Ice Cream & Frozen Yogurt','Snack, Energy & Granola Bars','Yogurt','Cereal','Breads & Buns','Soda',
 'Chips, Pretzels & Snacks','Chocolate','Candy','Cookies & Biscuits','Milk','Frozen Dinners & Entrees',
 'Ketchup, Mustard, BBQ & Cheese Sauce','Salad Dressing & Mayonnaise','Popcorn, Peanuts, Seeds & Related Snacks',
 'Cheese','Fruit & Vegetable Juice, Nectars & Fruit Drinks','Pasta by Shape & Type','Other Snacks'}
BRANDS=["BEN & JERRY'S","HAAGEN-DAZS","BREYERS","TALENTI","MAGNUM","KLONDIKE","DRUMSTICK","HALO TOP","OREO","CHIPS AHOY",
 "NUTTER BUTTER","RITZ","TRISCUIT","WHEAT THINS","GOLDFISH","CHEEZ-IT","PRINGLES","DORITOS","LAY'S","CHEETOS","FRITOS",
 "TOSTITOS","RUFFLES","SUN CHIPS","POP-SECRET","ORVILLE REDENBACHER'S","CHEERIOS","FROSTED FLAKES","FROOT LOOPS",
 "LUCKY CHARMS","RAISIN BRAN","SPECIAL K","RICE KRISPIES","CAP'N CRUNCH","CINNAMON TOAST CRUNCH","WHEATIES","GRAPE-NUTS",
 "COCA-COLA","COKE","PEPSI","DR PEPPER","SPRITE","FANTA","7UP","A&W","CANADA DRY","GATORADE","SNAPPLE","TROPICANA",
 "MINUTE MAID","SIMPLY ORANGE","OCEAN SPRAY","CHOBANI","YOPLAIT","DANNON","ACTIVIA","FAGE","SIGGI'S","OIKOS","STONYFIELD",
 "CLIF","KIND","NATURE VALLEY","QUEST","RXBAR","LUNA","POWER CRUNCH","PURE PROTEIN","SNICKERS","M&M'S","TWIX","MILKY WAY",
 "KIT KAT","REESE'S","HERSHEY'S","BUTTERFINGER","SKITTLES","STARBURST","TWIZZLERS","SOUR PATCH KIDS","HARIBO","TOBLERONE",
 "LINDT","GHIRARDELLI","WONDER","SARA LEE","NATURE'S OWN","DAVE'S KILLER BREAD","THOMAS'","KING'S HAWAIIAN","PEPPERIDGE FARM",
 "KRAFT","VELVEETA","PHILADELPHIA","CABOT","TILLAMOOK","BABYBEL","LAUGHING COW","SARGENTO","HEINZ","HELLMANN'S","FRENCH'S",
 "SWEET BABY RAY'S","HIDDEN VALLEY","SKIPPY","JIF","NUTELLA","SILK","OATLY","HORIZON","FAIRLIFE","LACTAID","STOUFFER'S",
 "LEAN CUISINE","HOT POCKETS","DIGIORNO","TOTINO'S","BANQUET","MARIE CALLENDER'S","AMY'S","BARILLA","RONZONI","MUELLER'S",
 "ANNIE'S","PLANTERS","BLUE DIAMOND","EGGO","POP-TARTS","JELL-O"]
NUTS={'1008':'kcal','1003':'protein','1004':'fat','1258':'satfat','1005':'carb','2000':'sugar','1235':'addsugar',
 '1079':'fiber','1093':'sodium','1051':'water','1253':'cholesterol','1087':'calcium'}
NEED={'kcal','protein','fat','carb','sugar','sodium'}
PER_BRAND=14

# ---- parsing the ingredient statement ---------------------------------------------------------
MARK=re.compile(r'(CONTAINS\s+)?(LESS THAN|\d+%?\s+OR LESS|2%?\s+OR LESS)[^:,]*(OF|:)?',re.I)
TWO=re.compile(r'(LESS THAN\s*2\s*%|2\s*%\s*OR LESS|CONTAINS\s*2\s*%\s*OR LESS|CONTAINS LESS THAN\s*2\s*%)',re.I)
ALLERG=re.compile(r'\bCONTAINS\s*:?\s*(MILK|WHEAT|SOY|EGG|PEANUT|TREE NUT|FISH|SHELLFISH|SESAME)',re.I)
def split_top(s):
    out=[];d=0;cur=''
    for ch in s:
        if ch in '([{':d+=1
        elif ch in ')]}':d=max(0,d-1)
        if ch in ',;' and d==0:out.append(cur);cur=''
        else:cur+=ch
    if cur.strip():out.append(cur)
    return [x.strip() for x in out if x.strip()]
def clean(name):
    n=name.upper().strip()
    n=re.sub(r'\*+|\u2122|\u00ae|\u00a9','',n)
    n=re.sub(r'^\s*(AND|AND/OR|OR)\s+','',n)
    n=re.sub(r'\s*\[[^\]]*\]','',n)
    n=re.sub(r'[^A-Z0-9%&\-\' ]',' ',n)
    return re.sub(r'\s+',' ',n).strip(' -')
STRIP=('ORGANIC','CERTIFIED ORGANIC','PURE','REAL','FRESH','NATURAL','PREMIUM','FINELY GROUND','GROUND','WHOLE','UNBLEACHED','BLEACHED','PASTEURIZED','FILTERED','ENRICHED')
def lookup(name):
    n=clean(name)
    for k in (n,ALIAS.get(n)):
        if k and k in ING:return k,ING[k]
    if n in ALIAS and ALIAS[n] in ING:return ALIAS[n],ING[ALIAS[n]]
    w=n
    for p in STRIP:
        if w.startswith(p+' ') and len(w)>len(p)+3:w=w[len(p)+1:]
    for k in (w,ALIAS.get(w)):
        if k and k in ING:return k,ING[k]
    if w.endswith('S') and w[:-1] in ING:return w[:-1],ING[w[:-1]]
    if w+'S' in ING:return w+'S',ING[w+'S']
    for pat,role in (('OIL','fat'),('BUTTER','fat'),('FLOUR','starch'),('STARCH','starch'),('SYRUP','sweet'),('SUGAR','sweet'),
        ('JUICE CONCENTRATE','sweet'),('PROTEIN','protein'),('MILK','protein'),('CHEESE','protein'),('CREAM','fat'),
        ('GUM','thickener'),('ACID','acid'),('EXTRACT','flavour'),('FLAVOR','flavour'),('SPICE','flavour'),('COLOR','colour'),
        ('VITAMIN','vitamin'),('CULTURES','other'),('SALT','salt'),('WATER','water'),('POWDER','flavour')):
        if pat in w:return None,dict(role=role,does=None,smiles=None,formula=None,of=None,guess=True)
    return None,None
def parse(stmt):
    """-> list of {name, sub:[...], under2:bool, key, role}"""
    s=re.sub(r'^\s*INGREDIENTS?\s*:?','',stmt.strip(),flags=re.I)
    s=re.split(r'\bCONTAINS\s*:',s)[0] if ALLERG.search(s) and re.search(r'\bCONTAINS\s*:',s) else s
    out=[];under=False
    for part in split_top(s):
        head=part;kids=[]
        m=re.match(r'^([^(]+)\((.*)\)\s*$',part,re.S)
        if m:head,inner=m.group(1),m.group(2);kids=[dict(name=clean(k),**dict(zip(('key','role'),(lambda t:(t[0],t[1]['role'] if t[1] else None))(lookup(k))))) for k in split_top(inner)]
        h=clean(head)
        if TWO.search(h):
            under=True
            h=TWO.sub('',h);h=re.sub(r'^\s*(CONTAINS|OF|EACH OF THE FOLLOWING|THE FOLLOWING)\s*','',h).strip(' :-')
            if not h:continue
        if not h or len(h)>70:continue
        if re.fullmatch(r'(CONTAINS|INGREDIENTS|AND|OR|OTHER|EACH)',h):continue
        k,v=lookup(h)
        e=dict(name=h,key=k,role=v['role'] if v else None,under2=under,sub=[x for x in kids if x['name']])
        if v and v.get('guess'):e['guess']=1
        out.append(e)
    return out

def main():
    zp,outdir=sys.argv[1],sys.argv[2]
    z=zipfile.ZipFile(zp)
    base=next(n for n in z.namelist() if n.endswith('branded_food.csv'))[:-len('branded_food.csv')]
    sel={}
    with z.open(base+'branded_food.csv') as f:
        for row in csv.DictReader(io.TextIOWrapper(f,encoding='utf-8',errors='replace')):
            if row['branded_food_category'] not in CATS or row['market_country']!='United States':continue
            if row['discontinued_date'] or len(row['ingredients'].strip())<25:continue
            b=(row['brand_name']+' '+row['brand_owner']).upper()
            for n in BRANDS:
                if n in b:sel.setdefault(n,[]).append(row);break
    print('brands matched',len(sel),'| candidate products',sum(len(v) for v in sel.values()))
    ids={r['fdc_id'] for v in sel.values() for r in v}
    desc={}
    with z.open(base+'food.csv') as f:
        for row in csv.DictReader(io.TextIOWrapper(f,encoding='utf-8',errors='replace')):
            if row['fdc_id'] in ids:desc[row['fdc_id']]=row['description'].strip()
    nut=collections.defaultdict(dict)
    with z.open(base+'food_nutrient.csv') as f:
        for row in csv.DictReader(io.TextIOWrapper(f,encoding='utf-8',errors='replace')):
            k=NUTS.get(row['nutrient_id'])
            if k and row['fdc_id'] in ids:
                try:nut[row['fdc_id']][k]=float(row['amount'])
                except ValueError:pass
    print('products with any nutrient data',len(nut))
    prods=[];dropped=[]
    for brand,rows in sel.items():
        seen=set();got=0
        for r in sorted(rows,key=lambda r:r['modified_date'],reverse=True):
            fid=r['fdc_id'];n=nut.get(fid,{})
            if not NEED<=set(n):continue
            d=desc.get(fid,'')
            key=re.sub(r'[^A-Z ]','',d.upper())[:28]
            if len(d)<4 or key in seen:continue
            # a panel that breaks physics is a data-entry error, not a food
            macro=n.get('fat',0)+n.get('carb',0)+n.get('protein',0);atw=4*n.get('protein',0)+4*n.get('carb',0)+9*n.get('fat',0)
            if macro>102 or n['kcal']>902 or (n['kcal']>20 and abs(n['kcal']-atw)>max(60,.45*atw)):
                dropped.append((d or fid,round(n['kcal'],1),round(atw,1),round(macro,1)));continue
            ing=parse(r['ingredients'])
            if len(ing)<2:continue
            seen.add(key);got+=1
            try:ss=float(r['serving_size'])
            except ValueError:ss=None
            prods.append(dict(id=fid,n=d[:70],brand=(r['brand_name'] or brand).title()[:34],owner=r['brand_owner'].title()[:40],
                cat=r['branded_food_category'],ss=ss,su=r['serving_size_unit'],sh=r['household_serving_fulltext'][:34],
                date=r['modified_date'],nut={k:round(v,2) for k,v in n.items()},ing=ing,raw=r['ingredients'][:1200]))
            if got>=PER_BRAND:break
    prods.sort(key=lambda p:(p['cat'],p['brand'],p['n']))
    print('products kept',len(prods),'| dropped for an impossible panel',len(dropped),dropped[:3])
    used=collections.Counter()
    for p in prods:
        for i in p['ing']:
            if i['key']:used[i['key']]+=1
            for s in i['sub']:
                if s['key']:used[s['key']]+=1
    tot=max(1,sum(len(p['ing']) for p in prods))
    cov=sum(1 for p in prods for i in p['ing'] if i['key'])/tot
    rol=sum(1 for p in prods for i in p['ing'] if i['role'])/tot
    print(f'ingredient names in the table: {cov*100:.0f}% of mentions; with a role, guesses included: {rol*100:.0f}%; {len(used)} distinct')
    # ---- molecules, built not measured ----------------------------------------------------
    from rdkit import Chem
    from rdkit.Chem import AllChem,rdMolDescriptors
    mols={}
    for k in sorted(used):
        v=ING[k]
        if not v['smiles']:continue
        m=Chem.MolFromSmiles(v['smiles'])
        if m is None:print('  cannot read SMILES for',k);continue
        f=rdMolDescriptors.CalcMolFormula(m).replace('+','').replace('-','')
        if f!=v['formula']:print('  REFUSED',k,'formula',f,'expected',v['formula']);continue
        mh=Chem.AddHs(m)
        if AllChem.EmbedMolecule(mh,randomSeed=0xf00d,useRandomCoords=True)!=0:print('  no geometry for',k);continue
        try:AllChem.MMFFOptimizeMolecule(mh,maxIters=2000)
        except Exception:pass
        c=mh.GetConformer();P=[[round(c.GetAtomPosition(i).x,2),round(c.GetAtomPosition(i).y,2),round(c.GetAtomPosition(i).z,2)] for i in range(mh.GetNumAtoms())]
        cen=[sum(x[i] for x in P)/len(P) for i in range(3)]
        mols[k]=dict(f=v['formula'],mw=round(sum(a.GetMass() for a in mh.GetAtoms()),1),
            e=[a.GetSymbol() for a in mh.GetAtoms()],xyz=[[round(p[i]-cen[i],2) for i in range(3)] for p in P],
            b=[[b.GetBeginAtomIdx(),b.GetEndAtomIdx(),int(b.GetBondTypeAsDouble())] for b in mh.GetBonds()])
    print('molecules built',len(mols),'of',sum(1 for k in used if ING[k]['smiles']),'that have a structure')
    info={k:dict(role=ING[k]['role'],does=ING[k]['does'],of=ING[k]['of'],n=used[k]) for k in used}
    os.makedirs(outdir,exist_ok=True)
    json.dump(dict(p=prods,i=info,roles=ROLES,src=base.rstrip('/'),dropped=len(dropped)),open(outdir+'/food.json','w'),separators=(',',':'))
    json.dump(mols,open(outdir+'/molecules.json','w'),separators=(',',':'))
    for f in ('food.json','molecules.json'):print(f'{outdir}/{f}',round(os.path.getsize(outdir+"/"+f)/1e6,2),'MB')
if __name__=='__main__':main()
