# German Road Accident Dashboard

by
@AaronBurat,
@timoeisert,
@Turrooo,
@WickAJ

A university data visualisation project for exploring road accidents in Germany. Our goal is to make geographic, temporal, and contextual patterns easier to investigate through coordinated interactive views.

The current dataset covers 2020–2025 and contains 1,543,799 records after the project's date consistency checks. Data comes from the [Unfallatlas of the Statistical Offices of the Federation and the Länder](https://unfallatlas.statistikportal.de/), which provides police-reported accidents involving personal injury. One row represents an accident, not one injured person. Population and area data come from [Destatis](https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/_inhalt.html), and administrative boundaries from [BKG](https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/aktuell/). The data is used under [DL-DE->BY-2.0](https://www.govdata.de/dl-de/by-2-0).

## Explore

- **Overview:** accident maps, development over time, and recurring time patterns.
- **Time & categories:** event comparisons and comparisons between two configurable groups.
- **Vehicle intersections:** involved road users, exact combinations in an UpSet plot, and vehicle trends.
- **Ranking:** regional comparisons and density views.

Shared filters connect the views across time, location, involved vehicles, severity, light, and road conditions. Population-based rates provide context but are not measures of risk per journey or kilometre travelled.

## Run locally

Python 3 is sufficient to serve the included dashboard; no build dependencies are needed:

```sh
python3 dashboard-neu/start.py
```

On Windows use `py -3` instead of `python3`. Open **http://127.0.0.1:5010/#overview**, keep the terminal open, and stop it with Ctrl+C. Do not open `index.html` directly. The interface uses JavaScript/D3 with HTML/CSS; data preparation uses Python, pandas, and NumPy (PyArrow is optional for the legacy Parquet cache).

## Repository

| Path | Contents |
| --- | --- |
| `dashboard-neu/` | Active dashboard, page modules, shared logic, and browser-ready data |
| `Setup/` | CSV quality checks, reproducible data preparation, binary export, and verification |
| `Setup/reference-data/` | Reference source files for population and geographic boundaries |

See [Setup instructions and cleanup guidance](Setup/README.md) for script order, dependencies, reports, and which data folders must be retained. The [dashboard documentation](dashboard-neu/README.md) contains further implementation details.
