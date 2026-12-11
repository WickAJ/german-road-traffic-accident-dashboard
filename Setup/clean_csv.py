"""Create a separate cleaned historical CSV: remove inconsistent dates and exact duplicate rows (formerly watch.py)."""
import argparse
import json
from pathlib import Path
from csv_checks import read_csv,date_checks

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',type=Path,default=Path(__file__).parent/'work'/'merged.csv')
    parser.add_argument('--output',type=Path,default=Path(__file__).parent/'work'/'cleaned.csv')
    args=parser.parse_args()
    if args.input.resolve()==args.output.resolve(): parser.error('Input and output must differ; source files are never overwritten')
    df=read_csv(args.input);bad=date_checks(df).any(axis=1);valid=df.loc[~bad];clean=valid.drop_duplicates()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    clean.to_csv(args.output,sep=';',index=False,encoding='utf-8-sig')
    report={'input_rows':len(df),'invalid_date_rows_removed':int(bad.sum()),'exact_duplicates_removed':len(valid)-len(clean),'output_rows':len(clean)}
    args.output.with_suffix('.report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))

if __name__=='__main__': main()
