"""Merge the six historical clean CSV files by column name, never by position (formerly date.py)."""
import argparse
from pathlib import Path
import pandas as pd
from csv_checks import read_csv

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input-dir',required=True,type=Path)
    parser.add_argument('--output',type=Path,default=Path(__file__).parent/'work'/'merged.csv')
    args=parser.parse_args();frames=[];columns=None
    for year in range(2020,2026):
        path=args.input_dir/f'U{year}_clean.csv';df=read_csv(path)
        if columns is None: columns=list(df.columns)
        if set(df.columns)!=set(columns): raise ValueError(f'{path}: column names differ; refusing positional renaming')
        if not pd.to_numeric(df.UJAHR,errors='coerce').eq(year).all(): raise ValueError(f'{path}: UJAHR differs from filename')
        frames.append(df[columns]);print(f'{year}: {len(df):,} rows')
    args.output.parent.mkdir(parents=True,exist_ok=True)
    pd.concat(frames,ignore_index=True).to_csv(args.output,sep=';',index=False,encoding='utf-8-sig')
    print(f'Merged {sum(map(len,frames)):,} rows -> {args.output}')

if __name__=='__main__': main()
