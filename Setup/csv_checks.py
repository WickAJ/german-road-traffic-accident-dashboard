"""Shared checks for the historical U<year>_clean.csv workflow (not the map build)."""
import json
from pathlib import Path
import pandas as pd

CODES = {'UMONAT':range(1,13),'USTUNDE':range(24),'UWOCHENTAG':range(1,8),
         'UKATEGORIE':range(1,4),'UART':range(10),'UTYP1':range(1,8),
         'ULICHTVERH':range(3),'IstStrassenzustand':range(3),
         **{c:range(2) for c in ['IstRad','IstPKW','IstFuss','IstKrad','IstGkfz','IstSonstige']}}

def read_csv(path):
    df=pd.read_csv(path,sep=';',dtype=str,encoding='utf-8-sig',low_memory=False)
    df.columns=df.columns.str.strip()
    if df.columns.duplicated().any(): raise ValueError(f'{path}: duplicate column names')
    return df

def date_checks(df):
    required={'Date','UJAHR','UMONAT'}
    if not required.issubset(df): raise ValueError(f'Missing columns: {sorted(required-set(df))}')
    dates=pd.to_datetime(df['Date'],format='%d-%m-%y',errors='coerce')
    return pd.DataFrame({
        'invalid_date':dates.isna(),
        'year_outside_2020_2025':dates.notna() & ~dates.dt.year.between(2020,2025),
        'year_mismatch':dates.notna() & dates.dt.year.ne(pd.to_numeric(df.UJAHR,errors='coerce')),
        'month_mismatch':dates.notna() & dates.dt.month.ne(pd.to_numeric(df.UMONAT,errors='coerce')),
    })

def audit(df,output):
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    missing=df.isna() | df.apply(lambda col: col.str.strip().eq('').fillna(False))
    pd.DataFrame({'column':df.columns,'missing_values':missing.sum().values,
                  'percent':(missing.mean()*100).round(2).values}).to_csv(output/'missing_values.csv',sep=';',index=False)
    problems=date_checks(df)
    problems['missing_values']=missing.any(axis=1)
    for col,allowed in CODES.items():
        if col not in df: raise ValueError(f'Missing column: {col}')
        problems[col+'_invalid']=~pd.to_numeric(df[col],errors='coerce').isin(allowed)
    for col,low,high in [('XGCSWGS84',5.5,15.5),('YGCSWGS84',47,55.5)]:
        if col not in df: raise ValueError(f'Missing column: {col}')
        values=pd.to_numeric(df[col].str.replace(',','.',regex=False),errors='coerce')
        problems[col+'_invalid']=~values.between(low,high)
    problems['duplicate_row']=df.duplicated(keep=False)
    flagged=problems.any(axis=1)
    rows=df.loc[flagged].copy()
    rows['issues']=problems.loc[flagged].apply(lambda r:', '.join(r.index[r]),axis=1)
    rows.to_csv(output/'flagged_rows.csv',sep=';',index=False)
    report={'rows':len(df),'flagged_rows':int(flagged.sum()),
            'extra_duplicate_rows':int(df.duplicated().sum()),
            'missing_map_fields':sorted({'ULAND','UIDENTSTLAE'}-set(df)),
            'checks':{k:int(v) for k,v in problems.sum().items()}}
    (output/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    pd.Series(report['checks'],name='count').rename_axis('check').to_csv(output/'checks.csv',sep=';')
    print(json.dumps(report,indent=2))
    return report
