"""Build region population/area metadata from the Destatis district workbook.

Default input: Setup/reference-data/04-kreise.xlsx.
Default output: Setup/output/data/regions.json.
Uses only the Python standard library. Run python Setup/build_regions.py --help."""
from pathlib import Path
import json
import re
import zipfile
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
DASHBOARD = HERE.parent / 'dashboard-neu'
import argparse
parser=argparse.ArgumentParser(description=__doc__.split('\n')[0])
parser.add_argument('--source', type=Path, default=HERE/'reference-data'/'04-kreise.xlsx')
parser.add_argument('--output', type=Path, default=HERE/'output'/'data'/'regions.json')
args=parser.parse_args()
SOURCE,TARGET=args.source,args.output

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'rel': 'http://schemas.openxmlformats.org/package/2006/relationships'}

# District types in the table. "Stadtkreis" is the Baden-Württemberg name for a kreisfreie Stadt.
INDEPENDENT_CITY_TYPES = {'Kreisfreie Stadt', 'Stadtkreis'}

# How district codes in the accident data are mapped onto the 400 districts of this table.
# Applied later by the accident build, stored here so every script uses the same rules.
KEY_REMAP = {
    # Berlin and Hamburg are one district each in the population table (11000, 02000),
    # but the accident data codes them by borough (e.g. 11001-11012, 02112, 02405).
    'land_prefix': {'11': '11000', '02': '02000'},
    # Eisenach (16056) lost its district-free status on 1 July 2021 and became part of the
    # Wartburgkreis (16063). Accidents from 2020 and the first half of 2021 still carry 16056.
    'exact': {'16056': '16063'},
}


def read_sheet(path, name_contains):
    """Return the rows of the first sheet whose name contains `name_contains` as lists of strings."""
    with zipfile.ZipFile(path) as z:
        shared = []
        if 'xl/sharedStrings.xml' in z.namelist():
            for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS):
                shared.append(''.join(t.text or '' for t in si.iter(f"{{{NS['m']}}}t")))
        workbook = ET.fromstring(z.read('xl/workbook.xml'))
        rels = {r.get('Id'): r.get('Target') for r in
                ET.fromstring(z.read('xl/_rels/workbook.xml.rels')).findall('rel:Relationship', NS)}
        sheet = next(s for s in workbook.find('m:sheets', NS) if name_contains in s.get('name'))
        target = rels[sheet.get(f"{{{NS['r']}}}id")].lstrip('/')
        target = target if target.startswith('xl/') else 'xl/' + target
        rows = []
        for row in ET.fromstring(z.read(target)).find('m:sheetData', NS).findall('m:row', NS):
            values = []
            for cell in row.findall('m:c', NS):
                v = cell.find('m:v', NS)
                text = None if v is None else v.text
                if text is not None and cell.get('t') == 's':
                    text = shared[int(text)]
                elif cell.get('t') == 'inlineStr':
                    text = ''.join(t.text or '' for t in cell.iter(f"{{{NS['m']}}}t"))
                values.append((text or '').strip())
            rows.append(values)
        return rows


def short_label(name):
    """'Kiel, Landeshauptstadt' -> 'Kiel'; 'Region Hannover' stays unchanged."""
    return name.split(',')[0].strip()


rows = read_sheet(SOURCE, 'Landkreise')
title = next(r[0] for r in rows if r and r[0])
reference = re.search(r'am (\d{2})\.(\d{2})\.(\d{4})', title)
reference_date = f'{reference[3]}-{reference[2]}-{reference[1]}'
header = next(r for r in rows if r and r[0].startswith('Amtlicher'))
assert 'ZENSUS 2022' in ' '.join(header), 'Expected population based on Zensus 2022'

laender, kreise = {}, {}
for r in rows:
    if not r or not re.fullmatch(r'\d{2}|\d{5}', r[0]):
        continue                                   # skips title, header, footnotes, Regierungsbezirke (3 digits)
    code = r[0]
    if len(code) == 2:
        laender[code] = {'name': r[1], 'population': 0, 'area_km2': 0.0, 'kreise': []}
        continue
    _, kind, name, nuts3, area, population = r[:6]
    kreise[code] = {'name': name, 'label': short_label(name), 'type': kind,
                    'kreisfrei': kind in INDEPENDENT_CITY_TYPES, 'land': code[:2], 'nuts3': nuts3,
                    'area_km2': round(float(area), 2), 'population': int(float(population))}

for code, k in kreise.items():
    land = laender[k['land']]
    land['population'] += k['population']
    land['area_km2'] += k['area_km2']
    land['kreise'].append(code)
for land in laender.values():
    land['area_km2'] = round(land['area_km2'], 2)

# Sanity checks: fail loudly instead of writing a wrong file.
assert len(laender) == 16, f'{len(laender)} federal states'
assert len(kreise) == 400, f'{len(kreise)} districts'
assert all(land['kreise'] for land in laender.values())
for prefix, merged in KEY_REMAP['land_prefix'].items():
    assert laender[prefix]['kreise'] == [merged], f'{prefix} should consist of exactly {merged}'
for old, new in KEY_REMAP['exact'].items():
    assert old not in kreise and new in kreise, f'{old} -> {new} does not fit the table'
total = sum(k['population'] for k in kreise.values())

payload = {
    'meta': {
        'source': 'Statistisches Bundesamt (Destatis), Gemeindeverzeichnis-Informationssystem GV-ISys: '
                  'Kreisfreie Städte und Landkreise nach Fläche, Bevölkerung und Bevölkerungsdichte',
        'source_file': SOURCE.name,
        'url': 'https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/_inhalt.html',
        'reference_date': reference_date,
        'population_basis': 'Zensus 2022',
        'licence': '© Statistisches Bundesamt (Destatis); Vervielfältigung und Verbreitung mit Quellenangabe gestattet',
        'generated_by': 'dashboard-neu/build_regions.py',
        'population_total': total,
    },
    'key_remap': KEY_REMAP,
    'laender': laender,
    'kreise': kreise,
}
TARGET.parent.mkdir(parents=True, exist_ok=True)
TARGET.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{len(laender)} federal states, {len(kreise)} districts, {total:,} residents '
      f'(reference date {reference_date}) -> {TARGET}')
