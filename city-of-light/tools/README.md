Rebuilds `city-of-light/data` from public data. Needs numpy, scipy, pandas, geopandas, pyarrow, laspy, lazrs and pillow, and about 12 GB of memory.

    WORK=/some/folder; mkdir -p $WORK/city $WORK/dl/laz; cd $WORK/city
    python3 ept.py $WORK 7 600     # USGS laser scan, NY_NewYorkCity (run again if it reports missing tiles)
    python3 ovt.py $WORK           # Overture building outlines
    python3 addr.py $WORK          # Overture addresses
    python3 prep.py $WORK          # removes noise, finds ground level
    python3 export.py OUT_FOLDER   # measures buildings, thins points, writes the page's files
