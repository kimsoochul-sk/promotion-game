import zipfile,csv,io,json,collections,sys
z=zipfile.ZipFile('branded.zip');base='FoodData_Central_branded_food_csv_2025-04-24/'
cand=json.load(open('cand.json'))
cat={c[0]:c[3] for c in cand}
WANT={'1008':'kcal','1003':'protein','1004':'fat','1258':'satfat','1005':'carb','2000':'sugar','1093':'sodium','1079':'fiber'}
vals=collections.defaultdict(lambda:collections.defaultdict(list))
n=0
with z.open(base+'food_nutrient.csv') as f:
    for row in csv.DictReader(io.TextIOWrapper(f,encoding='utf-8',errors='replace')):
        n+=1;k=WANT.get(row['nutrient_id'])
        if not k:continue
        c=cat.get(row['fdc_id'])
        if not c:continue
        try:v=float(row['amount'])
        except:continue
        if 0<=v<=(4000 if k=='sodium' else 900 if k=='kcal' else 100):vals[c][k].append(v)
out={}
for c,d in vals.items():
    o={'n':max(len(v) for v in d.values())}
    for k,v in d.items():
        v.sort();o[k]=[round(v[int(p*(len(v)-1))],2) for p in (0,.1,.25,.5,.75,.9,1)]
    out[c]=o
json.dump(out,open('context.json','w'),separators=(',',':'))
print('rows',n,'categories',len(out))
for c,o in sorted(out.items())[:6]:print(' ',c,o['n'],'median sugar',o.get('sugar',[None]*4)[3],'median fat',o.get('fat',[None]*4)[3])
