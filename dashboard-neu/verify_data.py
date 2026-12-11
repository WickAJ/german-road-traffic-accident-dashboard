"""Compatibility entry point; implementation and instructions are in ../Setup (repository root)."""
from pathlib import Path
import runpy
import sys

HERE=Path(__file__).resolve().parent
if __name__=='__main__':
    script=HERE.parent/'Setup'/'verify_data.py'
    sys.argv=[str(script), *['--source', str(HERE.parent/'Setup'/'work'/'accidents-2020-2025.csv'), '--data-dir', str(HERE/'data'), '--geography', str(HERE/'geography.js')], *sys.argv[1:]]
    sys.path.insert(0,str(script.parent))
    runpy.run_path(str(script),run_name='__main__')
