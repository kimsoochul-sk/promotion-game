"""Fetches the official gene name, protein name and canonical sequence for every UniProt accession in a
built kinases.json, and writes data/names.json. The gene symbols written by depositors
into PDB files are often obsolete (ECK for EPHA2, FGFBR for FGFR1), so the labels come
from UniProt instead.

    python3 fetch_names.py ../data/kinases.json ../data/names.json
"""
import json,sys,urllib.request,urllib.parse
accs=sorted({k['acc'] for k in json.load(open(sys.argv[1]))['k']})
out={}
for i in range(0,len(accs),100):
    q=' OR '.join('accession:'+a for a in accs[i:i+100])
    u='https://rest.uniprot.org/uniprotkb/search?'+urllib.parse.urlencode(
        dict(query=q,fields='accession,id,gene_primary,gene_names,protein_name,sequence',format='json',size=500))
    for e in json.load(urllib.request.urlopen(u,timeout=60))['results']:
        g=e.get('genes',[{}])
        out[e['primaryAccession']]=dict(
            gene=g[0].get('geneName',{}).get('value') if g else None,
            syn=[s['value'] for gg in g for s in gg.get('synonyms',[])]+[gg['geneName']['value'] for gg in g[1:] if gg.get('geneName')],
            name=e.get('proteinDescription',{}).get('recommendedName',{}).get('fullName',{}).get('value',''),
            entry=e.get('uniProtkbId',''),seq=e.get('sequence',{}).get('value',''))
json.dump(out,open(sys.argv[2],'w'))
print(len(out),'names written;',len([a for a in accs if a not in out]),'accessions had none')
