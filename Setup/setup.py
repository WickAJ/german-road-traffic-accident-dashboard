"""Build and verify dashboard binaries in a staging folder; optionally publish the verified files."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys

HERE=Path(__file__).resolve().parent
DASHBOARD=HERE.parent/'dashboard-neu'

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    source=parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--raw',type=Path,help='Folder containing 2020/ through 2025/, with one complete original CSV/TXT each')
    source.add_argument('--from-csv',type=Path,help='Reuse a harmonised CSV produced by build_accidents.py')
    source.add_argument('--from-parquet',type=Path,help='Reuse a previously harmonised table')
    parser.add_argument('--work-dir',type=Path,default=HERE/'work')
    parser.add_argument('--reports',type=Path,default=HERE/'reports')
    parser.add_argument('--output',type=Path,default=HERE/'output',help='Staging folder; must differ from dashboard-neu')
    parser.add_argument('--publish',action='store_true',help='After successful validation, replace the three accident data files in dashboard-neu/data')
    args=parser.parse_args()
    if args.output.resolve()==DASHBOARD.resolve(): parser.error('Use a separate staging folder and --publish')
    def run(script,*options):
        subprocess.run([sys.executable,str(HERE/script),*map(str,options)],check=True)
    table=args.from_csv or args.from_parquet or args.work_dir/'accidents-2020-2025.csv'
    if args.raw:
        run('build_accidents.py','--raw',args.raw,'--output',table,'--reports',args.reports)
    if not table.is_file(): parser.error(f'Missing source table: {table}')
    data=args.output/'data';data.mkdir(parents=True,exist_ok=True)
    for name in ['regions.json','districts.json']:
        shutil.copy2(DASHBOARD/'data'/name,data/name)
    run('build_bin.py','--source',table,'--output',data)
    run('verify_data.py','--source',table,'--data-dir',data)
    if args.publish:
        for name in ['accidents.bin','coords.bin','accidents.json']:
            shutil.copy2(data/name,DASHBOARD/'data'/name)
        print('Published verified accident data to dashboard-neu/data.')
    else: print(f'Verified files are in {data}. Dashboard files were not changed. Use --publish to replace them.')

if __name__=='__main__': main()
