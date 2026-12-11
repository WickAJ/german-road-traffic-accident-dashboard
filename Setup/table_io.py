"""Read the harmonised CSV; Parquet remains supported only for existing build caches."""
from pathlib import Path
import pandas as pd
from csv_checks import CODES


def read_table(path):
    path=Path(path)
    if path.suffix.lower()=='.parquet':
        return pd.read_parquet(path)
    df=pd.read_csv(path,sep=';',encoding='utf-8-sig',dtype={'ULAND':str,'KREIS':str,'UGEMEINDE':str},low_memory=False,float_precision="round_trip")
    required=['ULAND','KREIS','Date','UJAHR','UMONAT','USTUNDE','UWOCHENTAG','UKATEGORIE','UART','UTYP1','ULICHTVERH','IstStrassenzustand','IstPKW','IstRad','IstFuss','IstKrad','IstGkfz','IstSonstige','XGCSWGS84','YGCSWGS84']
    missing=set(required)-set(df.columns)
    if missing: raise ValueError(f'Missing harmonised columns: {sorted(missing)}. Use build_accidents.py with complete original downloads; the historical clean CSV is not a map-ready input.')
    df['Date']=pd.to_datetime(df['Date'],format='%Y-%m-%d',errors='raise')
    if df[required].isna().any().any(): raise ValueError('Missing values in required harmonised columns')
    for col,allowed in CODES.items():
        if not df[col].isin(allowed).all(): raise ValueError(f'{col}: invalid category codes')
    if not (df.Date.dt.year.eq(df.UJAHR) & df.Date.dt.month.eq(df.UMONAT) & df.Date.dt.year.between(2020,2025)).all():
        raise ValueError('Dates must agree with year/month and lie within 2020–2025')
    return df
