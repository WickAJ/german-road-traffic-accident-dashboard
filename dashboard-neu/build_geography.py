"""Compatibility entry point; implementation and instructions are in ../Setup (repository root)."""
from pathlib import Path
import runpy
import sys

HERE=Path(__file__).resolve().parent
if __name__=='__main__':
    script=HERE.parent/'Setup'/'build_geography.py'
    sys.argv=[str(script), *['--source', str(HERE.parent/'Setup'/'reference-data'/'vg2500'/'vg2500_12-31.utm32s.gpkg.zip'), '--regions', str(HERE/'data'/'regions.json'), '--output', str(HERE)], *sys.argv[1:]]
    sys.path.insert(0,str(script.parent))
    runpy.run_path(str(script),run_name='__main__')
