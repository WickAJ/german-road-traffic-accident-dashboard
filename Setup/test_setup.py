"""Small regression checks for CSV schema handling and date validation."""
import tempfile
import unittest
from pathlib import Path
import pandas as pd
from csv_checks import date_checks
from table_io import read_table

class CSVChecks(unittest.TestCase):
    def test_dates(self):
        df=pd.DataFrame({'Date':['01-05-20','31-02-20','01-06-21'],'UJAHR':['2020','2020','2021'],'UMONAT':['5','2','5']})
        self.assertEqual(date_checks(df).any(axis=1).tolist(),[False,True,True])

    def test_map_identifiers_required(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'incomplete.csv'
            path.write_text('Date;UJAHR;UMONAT\n2020-05-01;2020;5\n')
            with self.assertRaisesRegex(ValueError,'Missing harmonised columns'): read_table(path)

    def test_leading_zeros_and_dates(self):
        row={'ULAND':'01','KREIS':'01001','UGEMEINDE':'000','Date':'2020-05-01','UJAHR':2020,'UMONAT':5,'USTUNDE':12,'UWOCHENTAG':6,'UKATEGORIE':3,'UART':0,'UTYP1':1,'ULICHTVERH':0,'IstStrassenzustand':0,'XGCSWGS84':9.4,'YGCSWGS84':54.8}
        row.update({c:0 for c in ['IstPKW','IstRad','IstFuss','IstKrad','IstGkfz','IstSonstige']})
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'combined.csv';pd.DataFrame([row]).to_csv(path,sep=';',index=False)
            df=read_table(path)
            self.assertEqual(df.ULAND.iloc[0],'01');self.assertEqual(df.KREIS.iloc[0],'01001')
            self.assertEqual(df.Date.iloc[0],pd.Timestamp('2020-05-01'))
            row['USTUNDE']=24;pd.DataFrame([row]).to_csv(path,sep=';',index=False)
            with self.assertRaisesRegex(ValueError,'USTUNDE'): read_table(path)

if __name__=='__main__': unittest.main()
