"""Independently verify browser files against the harmonised CSV.

Defaults: Setup/work/accidents-2020-2025.csv and Setup/output/data.
State geometry is read from the active dashboard.
Checks counts, categories, coordinates, dates, region keys and geometry.
Run python Setup/verify_data.py --help for explicit paths."""
from pathlib import Path
import json
import sys
import numpy as np
import pandas as pd
from table_io import read_table

HERE = Path(__file__).resolve().parent
DASHBOARD = HERE.parent / 'dashboard-neu'
import argparse
parser=argparse.ArgumentParser(description=__doc__.split('\n')[0])
parser.add_argument('--source',type=Path,default=HERE/'work'/'accidents-2020-2025.csv')
parser.add_argument('--data-dir',type=Path,default=HERE/'output'/'data')
parser.add_argument('--geography',type=Path,default=DASHBOARD/'geography.js')
args=parser.parse_args()
failures = []


def check(name, ok, detail=''):
    print(f'{"ok  " if ok else "FAIL"}  {name}{"" if ok else "  " + detail}')
    if not ok:
        failures.append(name)


def same_counts(name, table_values, bin_values, size):
    a = np.bincount(np.asarray(table_values, dtype=np.int64), minlength=size)
    b = np.bincount(np.asarray(bin_values, dtype=np.int64), minlength=size)
    diff = np.flatnonzero(a != b)
    check(name, a.shape == b.shape and not diff.size, f'differs at {diff[:5].tolist()}')


df = read_table(args.source)
df = df.astype({c: 'int64' for c in df.select_dtypes('integer').columns})   # int8 would overflow in products below
regions = json.loads((args.data_dir / 'regions.json').read_text(encoding='utf-8'))
meta = json.loads((args.data_dir / 'accidents.json').read_text(encoding='utf-8'))
raw = (args.data_dir / 'accidents.bin').read_bytes()
n = meta['count']
col = {name: np.frombuffer(raw, dtype={'uint8': 'u1', 'uint16': '<u2'}[c['type']], count=n, offset=c['offset'])
       for name, c in meta['columns'].items()}
xy = np.frombuffer((args.data_dir / 'coords.bin').read_bytes(), dtype='<f4')

print(f'{len(df):,} accidents in the table, {n:,} in accidents.bin\n')

# --- structure ---------------------------------------------------------------------------------------
check('same number of accidents', len(df) == n, f'{len(df)} vs {n}')
check('accidents.bin size = sum of columns', len(raw) == sum(np.dtype({'uint8': 'u1', 'uint16': '<u2'}[c['type']]).itemsize * n
                                                         for c in meta['columns'].values()))
check('coords.bin has lon + lat for every accident', xy.size == 2 * n)
check('accidents sorted by day (required by shared/data.js)', bool(np.all(np.diff(col['day'].astype(np.int32)) >= 0)))
check('district keys = regions.json', meta['kreise'] == sorted(regions['kreise']))
check('state keys and names = regions.json', meta['laender'] == sorted(regions['laender'])
      and meta['laender_names'] == [regions['laender'][k]['name'] for k in meta['laender']])
check('every accident has a known district', int(col['kreis'].max()) < len(meta['kreise']))
check('district belongs to its state', bool(np.all(np.array([k[:2] for k in meta['kreise']])[col['kreis']]
                                                    == np.array(meta['laender'])[col['land']])))

# --- counts: table vs. binary --------------------------------------------------------------------------
days = (df.Date - pd.Timestamp(meta['days']['first'])).dt.days
same_counts('accidents per day', days, col['day'], meta['days']['count'])
same_counts('accidents per state', df.ULAND.map({k: i for i, k in enumerate(meta['laender'])}), col['land'], 16)
same_counts('accidents per district', df.KREIS.map({k: i for i, k in enumerate(meta['kreise'])}), col['kreis'], len(meta['kreise']))
for name, column, size in [('severity', 'UKATEGORIE', 4), ('light', 'ULICHTVERH', 3), ('surface', 'IstStrassenzustand', 3),
                           ('hour', 'USTUNDE', 24), ('kind', 'UART', 10), ('type', 'UTYP1', 8)]:
    same_counts(f'accidents per {name}', df[column], col[name], size)
same_counts('accidents per weekday (Monday = 0)', (df.UWOCHENTAG + 5) % 7, col['weekday'], 7)
check('weekday column agrees with the date', bool(np.all(((col['day'].astype(np.int64) + 2) % 7) == col['weekday'])))  # 1 Jan 2020 = Wednesday
mask = sum(df[c].astype(int) * 2 ** i for i, c in enumerate(['IstPKW', 'IstRad', 'IstFuss', 'IstKrad', 'IstGkfz', 'IstSonstige']))
same_counts('accidents per vehicle combination', mask, col['vehicles'], 64)
same_counts('hour × weekday', ((df.UWOCHENTAG + 5) % 7) * 24 + df.USTUNDE, col['weekday'].astype(int) * 24 + col['hour'], 168)
same_counts('severity × light × surface', df.UKATEGORIE * 9 + df.ULICHTVERH * 3 + df.IstStrassenzustand,
            col['severity'].astype(int) * 9 + col['light'] * 3 + col['surface'], 36)
same_counts('district × day', df.KREIS.map({k: i for i, k in enumerate(meta['kreise'])}) * 2192 + days,
            col['kreis'].astype(np.int64) * 2192 + col['day'], len(meta['kreise']) * 2192)

# Coordinates: same set of points (order-independent), rounded to float32 precision.
key = lambda lon, lat: np.sort(np.round(np.asarray(lon, 'f4'), 4).astype(np.float64) * 1e6 + np.round(np.asarray(lat, 'f4'), 4))
check('same coordinates', np.array_equal(key(df.XGCSWGS84, df.YGCSWGS84), key(xy[:n], xy[n:])))
check('coordinates inside Germany', bool(xy[:n].min() > 5.5 and xy[:n].max() < 15.5 and xy[n:].min() > 47 and xy[n:].max() < 55.5))

# --- reference values in accidents.json and regions.json -------------------------------------------------
check('checks.per_year', meta['checks']['per_year'] == {str(y): int(c) for y, c in df.Date.dt.year.value_counts().sort_index().items()})
check('checks.per_land', meta['checks']['per_land'] == {k: int(c) for k, c in df.ULAND.value_counts().sort_index().items()})
check('regions: 16 states, 400 districts', len(regions['laender']) == 16 and len(regions['kreise']) == 400)
check('regions: state population = sum of its districts', all(
    land['population'] == sum(regions['kreise'][k]['population'] for k in land['kreise']) for land in regions['laender'].values()))

# --- map borders -----------------------------------------------------------------------------------------
geo_text = (args.geography).read_text(encoding='utf-8')
geo = json.loads(geo_text[geo_text.index('=') + 1:geo_text.rstrip().rindex(';')])
check('geography.js has one border per state, same names', sorted(f['properties']['name'] for f in geo['features'])
      == sorted(meta['laender_names']))
districts = json.loads((args.data_dir / 'districts.json').read_text(encoding='utf-8'))
check('data/districts.json has one border per district, same keys', sorted(f['properties']['key'] for f in districts['features'])
      == meta['kreise'])
lon_lat = np.array([c for f in districts['features'] for poly in (f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon'
                    else [f['geometry']['coordinates']]) for ring in poly for c in ring])
check('district borders inside Germany (lon/lat)', bool(lon_lat[:, 0].min() > 5.5 and lon_lat[:, 0].max() < 15.5
                                                        and lon_lat[:, 1].min() > 47 and lon_lat[:, 1].max() < 55.5))

print(f'\n{"All checks passed." if not failures else f"{len(failures)} check(s) failed."}')
sys.exit(1 if failures else 0)
