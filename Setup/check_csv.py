"""Report missing values, dates, coordinates, codes and duplicates (formerly prüf.py)."""
import argparse
from pathlib import Path
from csv_checks import read_csv,audit

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',type=Path,default=Path(__file__).parent/'work'/'merged.csv')
    parser.add_argument('--reports',type=Path,default=Path(__file__).parent/'reports'/'csv')
    args=parser.parse_args();audit(read_csv(args.input),args.reports)

if __name__=='__main__': main()
