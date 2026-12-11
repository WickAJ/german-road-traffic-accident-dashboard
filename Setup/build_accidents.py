"""Merge full original annual CSV/TXT downloads into a checked combined CSV.

Default inputs: Setup/raw/unfallatlas/<year> and the existing regions.json.
Default output: Setup/work/accidents-2020-2025.csv; reports: Setup/reports.
Input fields are harmonised by name. Inconsistent ID dates are reported and excluded.
No duplicate removal is performed. Parquet output is supported only for old entry points.
Run python Setup/build_accidents.py --help for explicit paths."""
from pathlib import Path
import json
import pandas as pd

HERE = Path(__file__).resolve().parent
DASHBOARD = HERE.parent / 'dashboard-neu'
import argparse
parser=argparse.ArgumentParser(description=__doc__.split('\n')[0])
parser.add_argument('--raw', type=Path, default=HERE/'raw'/'unfallatlas')
parser.add_argument('--regions', type=Path, default=DASHBOARD/'data'/'regions.json')
parser.add_argument('--output', type=Path, default=HERE/'work'/'accidents-2020-2025.csv')
parser.add_argument('--reports', type=Path, default=HERE/'reports')
args=parser.parse_args()
RAW,REGIONS,TARGET=args.raw,args.regions,args.output

RENAME = {'STRZUSTAND': 'IstStrassenzustand'}           # 2020 uses the old name
CODES = {                                                # column -> allowed values (dataset description)
    'UMONAT': range(1, 13), 'USTUNDE': range(0, 24), 'UWOCHENTAG': range(1, 8),
    'UKATEGORIE': range(1, 4), 'UART': range(0, 10), 'UTYP1': range(1, 8),
    'ULICHTVERH': range(0, 3), 'IstStrassenzustand': range(0, 3),
    **{c: range(0, 2) for c in ['IstRad', 'IstPKW', 'IstFuss', 'IstKrad', 'IstGkfz', 'IstSonstige']},
}
REQUIRED = ['UIDENTSTLAE', 'ULAND', 'UREGBEZ', 'UKREIS', 'UGEMEINDE', 'UJAHR', *CODES,
            'XGCSWGS84', 'YGCSWGS84', 'LINREFX', 'LINREFY']


def read_year(folder):
    files = [f for f in folder.iterdir() if f.suffix.lower() in ('.csv', '.txt')]
    assert len(files) == 1, f'{folder}: expected exactly one data file, found {[f.name for f in files]}'
    df = pd.read_csv(files[0], sep=';', dtype=str, encoding='utf-8-sig').rename(columns=lambda c: c.strip()).rename(columns=RENAME)
    missing = [c for c in REQUIRED if c not in df]
    assert not missing, f'{files[0].name}: missing columns {missing}'
    df = df[REQUIRED].copy()                             # drops OBJECTID/OID_, PLST and anything else
    year = int(folder.name)
    assert (df.UJAHR.astype(int) == year).all(), f'{files[0].name}: UJAHR differs from folder {year}'
    df['QUELLDATEI'] = f'{folder.name}/{files[0].name}'
    return df


years = [RAW / str(y) for y in range(2020, 2026)]
missing = [str(y) for y in years if not y.is_dir()]
if missing: parser.error('Expected one complete original CSV/TXT per year (2020–2025). Missing folders: ' + ', '.join(missing))
df = pd.concat([read_year(p) for p in years], ignore_index=True)
assert not df[REQUIRED].isna().any().any(), 'empty values in required columns'

# --- codes: integers, value ranges -------------------------------------------------------------
df['UJAHR'] = df.UJAHR.astype('int16')
for col, allowed in CODES.items():
    df[col] = df[col].astype(int)
    bad = ~df[col].isin(allowed)
    assert not bad.any(), f'{col}: unexpected values {sorted(df.loc[bad, col].unique())}'
    df[col] = df[col].astype('int8')

# --- region keys (strings with leading zeros, as in the official key) --------------------------
df['ULAND'] = df.ULAND.str.zfill(2)                      # 2021 partly writes "1" instead of "01"
df['UREGBEZ'] = df.UREGBEZ.str.zfill(1)
df['UKREIS'] = df.UKREIS.str.zfill(2)
df['UGEMEINDE'] = df.UGEMEINDE.str.zfill(3)
df['KREIS_ORIGINAL'] = df.ULAND + df.UREGBEZ + df.UKREIS
regions = json.loads(REGIONS.read_text(encoding='utf-8'))
remap = regions['key_remap']
kreis = df.KREIS_ORIGINAL.replace(remap['exact'])
prefix = kreis.str[:2]
df['KREIS'] = kreis.where(~prefix.isin(list(remap['land_prefix'])), prefix.map(remap['land_prefix']))
unknown = ~df.KREIS.isin(regions['kreise'])
assert not unknown.any(), f'district keys not in regions.json: {df.loc[unknown, "KREIS"].value_counts().head(10).to_dict()}'

# --- coordinates (decimal comma) ----------------------------------------------------------------
for col in ['XGCSWGS84', 'YGCSWGS84', 'LINREFX', 'LINREFY']:
    df[col] = df[col].str.replace(',', '.', regex=False).astype('float64')
assert df.XGCSWGS84.between(5.5, 15.5).all() and df.YGCSWGS84.between(47, 55.5).all(), 'coordinate outside Germany'

# --- day of the accident, encoded in the accident ID ---------------------------------------------
# UIDENTSTLAE = ULAND(2) + YY(2) + MM(2) + DD(2) + ... ; 2021 NRW IDs lost their leading zero.
df['UIDENTSTLAE'] = df.UIDENTSTLAE.str.zfill(20)
uid = df.UIDENTSTLAE
id_date = pd.to_datetime('20' + uid.str[2:8], format='%Y%m%d', errors='coerce')
weekday = (id_date.dt.dayofweek + 1) % 7 + 1             # pandas Monday=0 -> Unfallatlas Sunday=1
checks = pd.DataFrame({
    'state':      uid.str[:2] == df.ULAND,
    'year':      id_date.dt.year == df.UJAHR,
    'month':     id_date.dt.month == df.UMONAT,
    'weekday': weekday == df.UWOCHENTAG,
})
consistent = checks.all(axis=1)
df['Date'] = id_date
remapped = int((df.KREIS != df.KREIS_ORIGINAL).sum())
read = len(df)
args.reports.mkdir(parents=True, exist_ok=True)
excluded=df.loc[~consistent].copy()
excluded['failed_checks'] = checks.loc[~consistent].apply(lambda row: ', '.join(row.index[~row]), axis=1)
excluded.to_csv(args.reports/'excluded_dates.csv', sep=';', index=False)
report={'input_rows':read,'kept_rows':int(consistent.sum()),'excluded_date_rows':int((~consistent).sum()),'failed_checks':{k:int(v) for k,v in (~checks).sum().items()},'district_rows_remapped':remapped,'duplicates_removed':0,'per_year':{str(y):int(n) for y,n in df.loc[consistent,'UJAHR'].value_counts().sort_index().items()}}
(args.reports/'build_report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
df = df[consistent]                                      # accidents whose ID date contradicts the official fields are dropped

# Same layout as the former Unfallatlas_2020-2025_final.csv, except ULAND + KREIS instead of
# UREGBEZ + UKREIS (KREIS = ULAND + UREGBEZ + UKREIS after key_remap, matches regions.json).
# Not kept: accident ID (not unique, see README), LINREFX/Y (UTM copy of the coordinates), PLST.
order = ['ULAND', 'KREIS', 'UGEMEINDE', 'UJAHR', 'UMONAT', 'USTUNDE', 'UWOCHENTAG',
         'UKATEGORIE', 'UART', 'UTYP1', 'ULICHTVERH', 'IstStrassenzustand',
         'IstRad', 'IstPKW', 'IstFuss', 'IstKrad', 'IstGkfz', 'IstSonstige',
         'XGCSWGS84', 'YGCSWGS84', 'Date']
df = df[order].reset_index(drop=True)
TARGET.parent.mkdir(parents=True, exist_ok=True)
if TARGET.suffix.lower()=='.parquet':
    df.to_parquet(TARGET,index=False)  # compatibility with the previous build entry point
else:
    df.to_csv(TARGET,sep=';',index=False,encoding='utf-8-sig',date_format='%Y-%m-%d')

# --- report ----------------------------------------------------------------------------------------
print(f'{read:,} accidents read from {len(years)} files')
print(f'dropped {read - len(df)} with a date in the accident ID that contradicts the official fields '
      f'(failed checks: {(~checks).sum().to_dict()})')
print(f'{len(df):,} accidents -> {TARGET}')
print('per year:', df.UJAHR.value_counts().sort_index().to_dict())
print(f'district key: all matched regions.json; remapped {remapped:,} (Berlin/Hamburg boroughs, Eisenach)')
