import pyarrow.parquet as pq,pyarrow.fs as pf,pyarrow.compute as pc,pyarrow.dataset as ds,concurrent.futures as cf,sys,pyarrow as pa
S=sys.argv[1];fs=pf.S3FileSystem(anonymous=True,region='us-west-2');R='overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building'
fl=[f.path for f in fs.get_file_info(pf.FileSelector(R))]
bb=(-74.05,40.68,-73.92,40.83)
def f(p):
    m=pq.ParquetFile(fs.open_input_file(p),pre_buffer=False).metadata;ix={m.schema.column(i).path:i for i in range(m.num_columns)};o=[]
    for g in range(m.num_row_groups):
        s=lambda c:m.row_group(g).column(ix['bbox.'+c]).statistics
        if s('xmin').min<bb[2] and s('xmax').max>bb[0] and s('ymin').min<bb[3] and s('ymax').max>bb[1]:o.append(g)
    return p,o
hit=[r for r in cf.ThreadPoolExecutor(32).map(f,fl) if r[1]];print([(p[-60:],g) for p,g in hit],flush=True)
T=[]
for p,g in hit:
    q=pq.ParquetFile(fs.open_input_file(p));c=[x for x in('id','geometry','bbox','height','num_floors','names','sources','class','has_parts') if x in q.schema_arrow.names];T.append(q.read_row_groups(g,columns=c))
t=pa.concat_tables(T,promote_options='permissive');x=t['bbox'].combine_chunks();t=t.filter(pc.and_(pc.and_(pc.greater(x.field('xmax'),bb[0]),pc.less(x.field('xmin'),bb[2])),pc.and_(pc.greater(x.field('ymax'),bb[1]),pc.less(x.field('ymin'),bb[3]))))
pq.write_table(t,S+'/city/b.parquet');print(t.num_rows,'height known',t.num_rows-t['height'].null_count,'named',t.num_rows-t['names'].null_count)
