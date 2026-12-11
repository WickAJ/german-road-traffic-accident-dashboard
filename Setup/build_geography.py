"""Build state and district boundaries from the official BKG VG2500 GeoPackage.

Default input: Setup/reference-data/vg2500/vg2500_12-31.utm32s.gpkg.zip.
Default output: Setup/output/geography.js and Setup/output/data/districts.json.
Uses existing regions.json unless --regions is supplied. Requires Shapely >= 2.1 and NumPy.
Simplifies shared boundaries, combines districts into states, and converts UTM32 to WGS84.
Source: https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/aktuell/
Credit: GeoBasis-DE / BKG (2025), dl-de/by-2-0.
Run python Setup/build_geography.py --help."""
from pathlib import Path
import json
import sqlite3
import zipfile
import numpy as np
import shapely
from shapely.geometry import mapping

HERE = Path(__file__).resolve().parent
DASHBOARD = HERE.parent / 'dashboard-neu'
import argparse
parser=argparse.ArgumentParser(description=__doc__.split('\n')[0])
parser.add_argument('--source', type=Path, default=HERE/'reference-data'/'vg2500'/'vg2500_12-31.utm32s.gpkg.zip')
parser.add_argument('--regions', type=Path, default=DASHBOARD/'data'/'regions.json')
parser.add_argument('--output', type=Path, default=HERE/'output')
args=parser.parse_args()
SOURCE,REGIONS=args.source,args.regions
HERE=args.output
SIMPLIFY_M = 120          # tolerance for coverage_simplify, in metres (VG2500 is already generalised)
DECIMALS = 4              # ~10 m, plenty for a 1:2,500,000 source

# --- UTM zone 32 (ETRS89 / GRS80) -> longitude, latitude: inverse Krüger series (accuracy ~1 mm) ----------------
A_AXIS, FLAT = 6378137.0, 1 / 298.257222101
K0, E0, LON0 = 0.9996, 500000.0, np.radians(9.0)
_n = FLAT / (2 - FLAT)
_A = A_AXIS / (1 + _n) * (1 + _n ** 2 / 4 + _n ** 4 / 64)
_BETA = [_n / 2 - 2 * _n ** 2 / 3 + 37 * _n ** 3 / 96, _n ** 2 / 48 + _n ** 3 / 15, 17 * _n ** 3 / 480]
_DELTA = [2 * _n - 2 * _n ** 2 / 3 - 2 * _n ** 3, 7 * _n ** 2 / 3 - 8 * _n ** 3 / 5, 56 * _n ** 3 / 15]


def utm32_to_lonlat(xy):
    """xy: array of [easting, northing] in metres -> array of [lon, lat] in degrees."""
    xi, eta = xy[:, 1] / (K0 * _A), (xy[:, 0] - E0) / (K0 * _A)
    xi1, eta1 = xi.copy(), eta.copy()
    for j, b in enumerate(_BETA, start=1):
        xi1 -= b * np.sin(2 * j * xi) * np.cosh(2 * j * eta)
        eta1 -= b * np.cos(2 * j * xi) * np.sinh(2 * j * eta)
    chi = np.arcsin(np.sin(xi1) / np.cosh(eta1))
    lat = chi + sum(d * np.sin(2 * j * chi) for j, d in enumerate(_DELTA, start=1))
    lon = LON0 + np.arctan2(np.sinh(eta1), np.cos(xi1))
    return np.round(np.column_stack([np.degrees(lon), np.degrees(lat)]), DECIMALS)


def read_geometry(blob):
    """GeoPackage geometry: 'GP' header (+ optional envelope), then standard WKB."""
    assert blob[:2] == b'GP', 'not a GeoPackage geometry'
    envelope = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
    return shapely.from_wkb(bytes(blob[8 + envelope:]))


def to_feature(geometry, properties):
    geometry = shapely.orient_polygons(shapely.transform(geometry, utm32_to_lonlat), exterior_cw=True)
    return {'type': 'Feature', 'properties': properties, 'geometry': mapping(geometry)}


# --- read ----------------------------------------------------------------------------------------------------
with zipfile.ZipFile(SOURCE) as archive:
    name = next(n for n in archive.namelist() if n.endswith('.gpkg'))
    database = sqlite3.connect(':memory:')
    database.deserialize(archive.read(name))
srid = database.execute("select srs_id from gpkg_geometry_columns where table_name = 'vg2500_krs'").fetchone()[0]
assert srid == 25832, f'expected EPSG:25832 (UTM zone 32), got {srid}'
rows = database.execute('select AGS, geom from vg2500_krs where GF = 9 order by AGS').fetchall()

regions = json.loads(REGIONS.read_text(encoding='utf-8'))
keys = [key for key, _ in rows]
assert sorted(keys) == sorted(regions['kreise']), (
    f'district keys differ from regions.json: only VG2500 {sorted(set(keys) - set(regions["kreise"]))}, '
    f'only regions {sorted(set(regions["kreise"]) - set(keys))}')

# --- simplify together, build states from districts -----------------------------------------------------------
districts = shapely.coverage_simplify(np.array([read_geometry(blob) for _, blob in rows]), SIMPLIFY_M)
states = {}
for key, geometry in zip(keys, districts):
    states.setdefault(key[:2], []).append(geometry)
states = {land: shapely.coverage_union_all(np.array(parts)) for land, parts in sorted(states.items())}
assert sorted(states) == sorted(regions['laender']), 'states differ from regions.json'

district_collection = {'type': 'FeatureCollection', 'features': [to_feature(g, {'key': k}) for k, g in zip(keys, districts)]}
state_collection = {'type': 'FeatureCollection', 'features': [
    to_feature(g, {'key': land, 'name': regions['laender'][land]['name']}) for land, g in states.items()]}

attribution = '© GeoBasis-DE / BKG (2025), dl-de/by-2-0'
for collection in (district_collection, state_collection):
    collection['source'] = f'VG2500, 31.12.2025, {attribution}'

(HERE / 'data').mkdir(parents=True, exist_ok=True)
(HERE / 'data' / 'districts.json').write_text(json.dumps(district_collection, separators=(',', ':')), encoding='utf-8')
(HERE / 'geography.js').write_text('window.ACCIDENT_GEOGRAPHY=' + json.dumps(state_collection, separators=(',', ':')) + ';\n', encoding='utf-8')

vertices = lambda geoms: int(sum(shapely.get_num_coordinates(g) for g in geoms))
size = lambda p: (HERE / p).stat().st_size / 1000
print(f'{len(keys)} districts ({vertices(districts):,} vertices) -> data/districts.json ({size("data/districts.json"):.0f} KB)')
print(f'{len(states)} federal states ({vertices(states.values()):,} vertices) -> geography.js ({size("geography.js"):.0f} KB)')
