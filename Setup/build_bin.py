"""Write browser binaries directly from the harmonised CSV.

Default input: Setup/work/accidents-2020-2025.csv.
Default output: Setup/output/data/{accidents.bin,coords.bin,accidents.json}.
Uses existing dashboard-neu/data/regions.json for region codes.
Columns are little-endian and sorted by date/district; coordinates use the same row order.
Read-back checks compare exported values to the source. Parquet input is optional compatibility.
Run python Setup/build_bin.py --help for explicit paths."""
from pathlib import Path
from datetime import date
import json
import numpy as np
import pandas as pd
from table_io import read_table

HERE = Path(__file__).resolve().parent
DASHBOARD = HERE.parent / 'dashboard-neu'
import argparse
parser=argparse.ArgumentParser(description=__doc__.split('\n')[0])
parser.add_argument('--source', type=Path, default=HERE/'work'/'accidents-2020-2025.csv')
parser.add_argument('--regions', type=Path, default=DASHBOARD/'data'/'regions.json')
parser.add_argument('--output', type=Path, default=HERE/'output'/'data')
args=parser.parse_args()
SOURCE,REGIONS,OUT=args.source,args.regions,args.output
FIRST_DAY = pd.Timestamp('2020-01-01')

df = read_table(SOURCE)
if df.empty: parser.error('The source table contains no accidents')
regions = json.loads(REGIONS.read_text(encoding='utf-8'))
land_keys = sorted(regions['laender'])                       # '01' … '16'
kreis_keys = sorted(regions['kreise'])                       # 400 district keys

# Sorted by day, then district: neighbouring accidents share values (smaller after gzip) and a
# date range is one contiguous block. Row order carries no other meaning.
df['day'] = (df.Date - FIRST_DAY).dt.days
df = df.sort_values(['day', 'KREIS'], kind='stable').reset_index(drop=True)
days = int(df.day.max()) + 1
last_day = df.Date.max().date()

VEHICLES = ['IstPKW', 'IstRad', 'IstFuss', 'IstKrad', 'IstGkfz', 'IstSonstige']
vehicle_mask = sum(df[c].to_numpy(np.uint8) << i for i, c in enumerate(VEHICLES))

# name: (dtype, values, description, codes). Larger types first so every column starts at a
# byte offset divisible by its size (required by typed arrays).
columns = {
    'day': ('uint16', df.day, f'days since {FIRST_DAY.date()} (0 … {days - 1})', None),
    'kreis': ('uint16', df.KREIS.map({k: i for i, k in enumerate(kreis_keys)}),
              'index into `kreise` (5-digit district key, see regions.json)', None),
    'land': ('uint8', df.ULAND.map({k: i for i, k in enumerate(land_keys)}),
             'index into `laender` (2-digit state key, see regions.json)', None),
    'severity': ('uint8', df.UKATEGORIE, 'UKATEGORIE',
                 {1: 'Persons killed', 2: 'Seriously injured', 3: 'Slightly injured'}),
    'light': ('uint8', df.ULICHTVERH, 'ULICHTVERH', {0: 'Daylight', 1: 'Twilight', 2: 'Darkness'}),
    'surface': ('uint8', df.IstStrassenzustand, 'IstStrassenzustand',
                {0: 'Dry', 1: 'Wet / damp / slippery', 2: 'Slippery (winter)'}),
    'vehicles': ('uint8', pd.Series(vehicle_mask),
                 'bit mask of the Ist… flags: 1 car, 2 bicycle, 4 pedestrian, 8 motorcycle, 16 goods vehicle, 32 other', None),
    'hour': ('uint8', df.USTUNDE, 'USTUNDE (0 … 23)', None),
    'weekday': ('uint8', (df.UWOCHENTAG + 5) % 7,
                'weekday with Monday = 0 … Sunday = 6 (converted from UWOCHENTAG, where 1 = Sunday)', None),
    'kind': ('uint8', df.UART, 'UART (kind of accident)', {
        0: 'Accident of another kind', 1: 'Collision with starting / stopping / stationary vehicle',
        2: 'Collision with vehicle moving ahead or waiting', 3: 'Collision with vehicle moving laterally in the same direction',
        4: 'Collision with oncoming vehicle', 5: 'Collision with vehicle turning into or crossing a road',
        6: 'Collision between vehicle and pedestrian', 7: 'Collision with an obstacle in the carriageway',
        8: 'Leaving the carriageway to the right', 9: 'Leaving the carriageway to the left'}),
    'type': ('uint8', df.UTYP1, 'UTYP1 (type of accident)', {
        1: 'Driving accident', 2: 'Turning-off accident', 3: 'Turning-into / crossing accident',
        4: 'Pedestrian crossing accident', 5: 'Accident involving stationary traffic',
        6: 'Accident in longitudinal traffic', 7: 'Other accident'}),
}

count = len(df)
parts, meta_columns, offset = [], {}, 0
for name, (dtype, values, description, codes) in columns.items():
    array = values.to_numpy()
    assert not pd.isna(array).any(), f'{name}: missing values'
    info = np.iinfo(dtype)
    assert array.min() >= info.min and array.max() <= info.max, f'{name}: values do not fit {dtype}'
    array = array.astype('<' + np.dtype(dtype).str[1:])
    assert offset % array.itemsize == 0, f'{name}: offset {offset} not aligned'
    meta_columns[name] = {'type': dtype, 'offset': offset, 'description': description,
                          **({'codes': {str(k): v for k, v in codes.items()}} if codes else {})}
    parts.append(array.tobytes())
    offset += array.nbytes

coords = np.concatenate([df.XGCSWGS84.to_numpy('<f4'), df.YGCSWGS84.to_numpy('<f4')])
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'accidents.bin').write_bytes(b''.join(parts))
(OUT / 'coords.bin').write_bytes(coords.tobytes())

meta = {
    'version': 1,
    'count': count,
    'generated_by': 'Setup/build_bin.py',
    'generated_on': date.today().isoformat(),
    'source': 'Unfallatlas 2020-2025 (Statistische Ämter des Bundes und der Länder), merged by build_accidents.py',
    'byte_order': 'little-endian',
    'files': {'accidents': 'accidents.bin', 'coords': 'coords.bin'},
    'days': {'first': str(FIRST_DAY.date()), 'last': str(last_day), 'count': days},
    'laender': land_keys,
    'laender_names': [regions['laender'][k]['name'] for k in land_keys],
    'kreise': kreis_keys,
    'columns': meta_columns,
    'coords': {'lon': {'type': 'float32', 'offset': 0, 'description': 'XGCSWGS84 (WGS84 longitude)'},
               'lat': {'type': 'float32', 'offset': count * 4, 'description': 'YGCSWGS84 (WGS84 latitude)'}},
    # Reference values for tests in the browser or Node.
    'checks': {'per_year': {str(y): int(n) for y, n in df.Date.dt.year.value_counts().sort_index().items()},
               'per_land': {land_keys[i]: int(n) for i, n in columns['land'][1].value_counts().sort_index().items()}},
}
(OUT / 'accidents.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

# --- read the files back the way the browser will and compare with the table -------------------------
raw = (OUT / 'accidents.bin').read_bytes()
for name, (dtype, values, _, _) in columns.items():
    back = np.frombuffer(raw, dtype='<' + np.dtype(dtype).str[1:], count=count, offset=meta_columns[name]['offset'])
    assert np.array_equal(back, values.to_numpy()), f'{name}: read-back differs'
xy = np.frombuffer((OUT / 'coords.bin').read_bytes(), dtype='<f4')
assert np.abs(xy[:count] - df.XGCSWGS84.to_numpy()).max() < 1e-5 and np.abs(xy[count:] - df.YGCSWGS84.to_numpy()).max() < 1e-5
assert np.array_equal(df.Date.to_numpy(), (FIRST_DAY + pd.to_timedelta(np.frombuffer(raw, '<u2', count), 'D')).to_numpy())

mb = lambda p: (OUT / p).stat().st_size / 1e6
print(f'{count:,} accidents, {len(columns)} columns, days {FIRST_DAY.date()} … {last_day}')
print(f'accidents.bin {mb("accidents.bin"):.1f} MB, coords.bin {mb("coords.bin"):.1f} MB, '
      f'accidents.json {mb("accidents.json") * 1000:.0f} KB; read-back identical')
