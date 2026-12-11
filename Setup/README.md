# Data setup

This folder contains the data preparation tools. **You do not need to run them to open the dashboard:** the browser-ready files are already included in `dashboard-neu/data/`.

Run the commands below from the repository root. Use Python 3.10 or newer. On Windows, use `py -3` instead of `python3` when creating the environment.

## Install build dependencies

```sh
python3 -m venv Setup/.venv
```

Activate it on macOS/Linux:

```sh
source Setup/.venv/bin/activate
```

Or in Windows PowerShell:

```powershell
.\Setup\.venv\Scripts\Activate.ps1
```

Then:

```sh
python -m pip install -r Setup/requirements.txt
```

## A. Rebuild the current dashboard data

### From original yearly downloads

Download the full annual CSV data from the official [Unfallatlas](https://unfallatlas.statistikportal.de/) under “Unfallatlas und OpenData”, and extract one CSV or TXT per year:

```text
Setup/raw/unfallatlas/
  2020/<original download>.csv
  2021/<original download>.csv
  2022/<original download>.csv
  2023/<original download>.csv
  2024/<original download>.csv
  2025/<original download>.csv
```

Keep the original headers and fields, especially `ULAND`, `UIDENTSTLAE`, `UREGBEZ`, and `UKREIS`. The pipeline reads semicolon-separated UTF-8 files and normalises the historical `STRZUSTAND` column name. Each year must contain exactly one data file.

```sh
python Setup/setup.py --raw Setup/raw/unfallatlas
```

Order of execution:

1. `build_accidents.py`: validate required fields and category codes; normalise region keys and decimal coordinates; derive dates from the accident ID and check them against state, year, month, and weekday; write one harmonised CSV containing the columns required for the dashboard.
2. `build_bin.py`: sort by day and district and write aligned binary columns, coordinates, and metadata. Read the binary files back and compare them with the table.
3. `verify_data.py`: independently check counts, dimensions, coordinates, and geographic references.

Invalid category codes, missing required fields, and unknown district keys stop the build. Inconsistent ID dates are excluded and recorded in `Setup/reports/excluded_dates.csv`; `build_report.json` records counts and exclusions. The production pipeline **does not remove duplicate-looking rows**: the existing dashboard preserves them, and matching attributes do not establish that two records describe the same accident.

Inputs are never edited. `Setup/work/`, `raw/`, `reports/`, and `output/` are ignored by Git. Changing the supported years also requires updating the dashboard's time controls and tests; this is not an arbitrary-year importer.

### Outputs and reuse

The normal flow is **original yearly CSVs → checked combined CSV → browser binaries**:

- `Setup/work/accidents-2020-2025.csv`: semicolon-separated, UTF-8, ISO dates (`YYYY-MM-DD`), state/district codes preserved as strings.
- `Setup/output/data/accidents.bin`: typed accident columns.
- `Setup/output/data/coords.bin`: coordinates in the same row order.
- `Setup/output/data/accidents.json`: column types, offsets, and dataset metadata.
- `Setup/reports/`: excluded rows and a build report.

The BIN file must remain together with its metadata and coordinate file. The committed snapshot contains 1,543,799 accidents from 2020–2025. To rebuild from a previously generated combined CSV:

```sh
python Setup/setup.py --from-csv Setup/work/accidents-2020-2025.csv
```

An externally archived legacy Parquet cache can optionally be used instead. The old cache directory has been removed from the repository:

```sh
python -m pip install -r Setup/requirements-parquet.txt
python Setup/setup.py --from-parquet "/path/to/archived/accidents-2020-2025.parquet"
```

### Publish only after reviewing the results

Run the same command with `--publish`, for example:

```sh
python Setup/setup.py --from-csv Setup/work/accidents-2020-2025.csv --publish
```

The CSV-to-binary conversion is direct: no Parquet file is created or required.

Only after successful verification will it replace the three accident files in `dashboard-neu/data/`. It does not commit or push anything. Reload the dashboard afterwards.

All scripts support `--help`. For individual steps:

```sh
python Setup/build_accidents.py --raw Setup/raw/unfallatlas
python Setup/build_bin.py
python Setup/verify_data.py
```

## B. Historical CSV checks from Datenkontrolle

These are English, parameterised versions of the original scripts:

| Original | Current script | Purpose |
| --- | --- | --- |
| `date.py` | `merge_csv.py` | Merge `U2020_clean.csv` through `U2025_clean.csv` |
| `prüf.py` | `check_csv.py` | Report missing values, invalid dates, mismatched years/months, invalid codes, implausible coordinates, and duplicate rows |
| `watch.py` | `clean_csv.py` | Write a separate CSV without inconsistent dates and exact duplicate rows |

```sh
python Setup/merge_csv.py --input-dir "/path/to/datenkontrolle"
python Setup/check_csv.py
python Setup/clean_csv.py
```

Outputs: `Setup/work/merged.csv`, reports in `Setup/reports/csv/`, and `Setup/work/cleaned.csv` with a cleaning report. Check the reports before using the cleaned file. These scripts never modify the supplied CSVs. Unlike the old merger, columns are matched by **name**, not silently renamed by position. The audit also checks hours and missing required values; cleaning rejects dates outside 2020–2025.

**This is a separate historical workflow, not an input to workflow A.** The supplied clean CSVs lack `ULAND` and `UIDENTSTLAE`. District fragments are ambiguous without the state key, and the original ID/date checks cannot be reproduced. Do not guess states from coordinates or assign a default state. Use the complete official downloads, or a previously harmonised CSV (or the optional legacy Parquet cache), to recreate the current dashboard data. The two workflows intentionally have different duplicate handling and can produce different totals.

## Optional: rebuild population data and map geometry

The default accident build reuses the committed `regions.json`, `districts.json`, and `geography.js`. To regenerate those assets, keep the original reference files in `Setup/reference-data/`:

- `04-kreise.xlsx`: Destatis district population/area table.
- `vg2500/vg2500_12-31.utm32s.gpkg.zip`: BKG administrative boundaries.

```sh
python -m pip install -r Setup/requirements-geography.txt
python Setup/build_regions.py
python Setup/build_geography.py --regions Setup/output/data/regions.json
```

These write reference assets into `Setup/output/`. Review them before manually replacing the corresponding runtime files. If region keys change, rebuild the accident data against the same `regions.json`. Do not mix geographic vintages without reviewing district remapping. Source attribution is retained in the generated assets.

The former `build_*.py` and `verify_data.py` paths in `dashboard-neu` remain as small compatibility entry points. They now use `Setup/raw/unfallatlas/` and `Setup/work/accidents-2020-2025.csv`; reference builds use `Setup/reference-data/`, while browser asset outputs remain in `dashboard-neu`; new work should use this folder and the staging workflow.

## What can be removed?

| Folder | Needed to run the new dashboard? | Cleanup guidance |
| --- | --- | --- |
| `Setup/reference-data/` | No | Keep these small source files for reproducible population/geometry builds. These are versioned source files; generated outputs are stored separately. |
| `dashboard-neu/data/` | **Yes** | Keep: the browser loads these binary/JSON files directly. |
| `Setup/work/`, `Setup/reports/`, `Setup/output/` | No | Generated files; removable after reviewing/archiving any reports you want to retain. |

The separate older `unfall_dachboard_v4` copy has the same distinction between top-level build data and `dashboard-neu/data`. It is not the active Git checkout. The active Git checkout now contains `dashboard-neu/` and `Setup/` directly at its root. Reference source files live in `Setup/reference-data/`; the legacy dashboard and Parquet cache have been removed.

## Regression checks

```sh
python -m unittest discover -s Setup -p "test_*.py"
```

Every complete build also runs the binary read-back and independent data verification checks.
