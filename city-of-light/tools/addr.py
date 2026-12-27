import re
s=open(__file__.replace('addr.py','ovt.py')).read().replace('theme=buildings/type=building','theme=addresses/type=address').replace("'id','geometry','bbox','height','num_floors','names','sources','class','has_parts'","'geometry','bbox','number','street','unit','postcode','postal_city'").replace('b.parquet','a.parquet')
s=s[:s.rindex('print(t.num_rows')]+"print(t.num_rows,t.schema.names);print(t.drop(['geometry','bbox']).slice(0,6).to_pylist())"
exec(s)
