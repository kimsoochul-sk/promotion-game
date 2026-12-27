`data/engines.json` is made from NASA's public data (needs numpy, pandas and scikit-learn; about 15 seconds):

    curl -LO https://data.nasa.gov/docs/legacy/CMAPSSData.zip && unzip CMAPSSData.zip -d cmapss
    python3 build_data.py cmapss ../data/engines.json
