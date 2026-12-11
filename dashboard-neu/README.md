> Data preparation tools now live in [Setup](../Setup/README.md). Start there for rebuilding, CSV checks, and cleanup guidance. The build scripts here are compatibility entry points.

# Aktuelles Unfall-Dashboard · macOS und Windows

**Dies ist die aktuelle Version aus unserem Entwurf**, mit drei verknüpften Seiten:

- **Overview:** Bundeslandkarte oder Scatterplot, Zeit-/Kategorievergleich mit „All accidents“ ohne Aufteilung und Monats-Heatmap.
- **Time & categories:** Platzhalter für eine neue Grafik oben und Vergleich zweier Gruppen unten.
- **Vehicle intersections:** drei Panels: UpSet mit Unfallzahlen je exakter Fahrzeugkombination (oben, volle Breite), darunter Danger Map (Häufigkeit × Anteil tödlich bzw. getötet/schwer verletzt, Punktfläche = Zahl dieser Unfälle) und Fingerprint der ausgewählten Kombinationen; Top 15 oder alle beobachteten Kombinationen. UpSet und Danger Map teilen eine Auswahl (eine oder mehrere Kombinationen, = Fahrzeugfilter): Klick auf Spalte oder Punkt wählt in beiden Diagrammen, nicht gewählte Punkte werden abgeschwächt; „Remove selection“ im UpSet hebt die Auswahl auf.

Das Dashboard läuft lokal im Browser. Die Oberfläche verwendet Englisch, diese Anleitung Deutsch.
Die ältere Panel-Version wurde aus diesem Repository entfernt.

## Gruppenarbeit und getrennte Unterseiten

Die Unterseiten liegen getrennt in `pages/overview/`, `pages/time/` und `pages/relationships/`, jeweils mit eigener HTML-, JavaScript- und CSS-Datei. Eine Anleitung zur Zuständigkeit, Schnittstelle und Zusammenführung steht in [TEAM.md](TEAM.md). Für alle drei Ansichten die Ordner `pages/` und `shared/` vollständig mitnehmen. Fehlende oder fehlerhafte Unterseiten zeigen einen Platzhalter; die übrigen Seiten bleiben verfügbar.

## macOS

### Einfacher Start

1. Python 3 muss installiert sein. Im Terminal mit `python3 --version` prüfen.
2. Diesen Ordner **`dashboard-neu`** öffnen.
3. **`start.command`** doppelklicken.
4. Ein Terminalfenster und anschließend der Browser öffnen sich.
5. Falls der Browser nicht automatisch öffnet: **http://127.0.0.1:5010/#overview** aufrufen.

Das Terminal geöffnet lassen. Zum Beenden dort **Ctrl+C** drücken.

### Start über das Terminal

Terminal öffnen, `cd ` mit einem Leerzeichen eingeben, diesen Ordner aus dem Finder ins Terminal ziehen und Enter drücken. Danach:

```sh
python3 start.py
```

Wenn `start.command` nach dem Kopieren nicht ausführbar ist, funktioniert der Terminalstart ebenfalls. Optional im Ordner ausführen:

```sh
chmod +x start.command
```

## Windows

### Einfacher Start

1. Python 3 installieren, falls noch nicht vorhanden. Beim Installieren die Option **Add python.exe to PATH** aktivieren; anschließend ein neues Terminal öffnen.
2. Falls der Ordner als ZIP vorliegt: zuerst vollständig entpacken.
3. Den Ordner **`dashboard-neu`** öffnen.
4. **`start.bat`** doppelklicken.
5. Das Fenster geöffnet lassen. Der Browser sollte automatisch starten.
6. Falls nicht: **http://127.0.0.1:5010/#overview** aufrufen.

Zum Beenden im Serverfenster **Strg+C** drücken. Falls Windows zum Beenden der Batchdatei nachfragt, bestätigen.

### Start über das Terminal

Im Explorer diesen Ordner öffnen, in die Adressleiste `cmd` eingeben und Enter drücken. Danach:

```bat
py -3 start.py
```

Wenn `py` nicht verfügbar ist, aber Python installiert ist:

```bat
python start.py
```

## Welche Dateien brauche ich?

Am einfachsten **den gesamten Ordner `dashboard-neu` kopieren**. Für den Betrieb werden diese Dateien gebraucht:

| Datei / Ordner | Zweck |
| --- | --- |
| `index.html` | Gemeinsamer Rahmen und Platzhalter für die Unterseiten |
| `styles.css` | Gemeinsames Layout und wiederverwendbare Komponenten |
| `app.js` | Module laden, gemeinsame Filter und zentrale Berechnungen |
| `calendar.js` | Datumsauswahl |
| `pages/` | Eigene HTML-, JS- und CSS-Dateien je Unterseite |
| `shared/` | Gemeinsame Diagrammhelfer |
| **`data/`** mit `accidents.json`, `accidents.bin`, `coords.bin`, `regions.json`, `districts.json` | Alle Unfälle im Spaltenformat, Koordinaten für die Karte, Bevölkerung/Fläche, Kreisgrenzen |
| `geography.js` | Bundeslandgrenzen |
| `start.py` | Lokaler Server, benötigt nur die Python-Standardbibliothek |
| `start.command` / `start.bat` | Bequemer Start für macOS / Windows |

**Keine zusätzlichen Python-Pakete installieren.** Panel, HoloViews, Datashader, pandas oder Node.js werden zum normalen Öffnen dieser Version nicht benötigt. Diese neue Version ist ein eigenständiges HTML/CSS/JavaScript-Dashboard; die ältere Panel-Anwendung wird nicht benötigt.

Die Referenzquellen in `../Setup/reference-data/` sind zum Öffnen nicht nötig. Die aufbereiteten Daten in `data/` sind bereits enthalten. Nach dem Start sind keine externen Kartendienste oder Internetverbindungen erforderlich.

`build_*.py`, `verify_data.py`, `README.md` und `TEAM.md` sind Entwicklungs- bzw. Dokumentationsdateien. Sie sind für die Bedienung nicht erforderlich.

## Wichtig: über den Server öffnen

`index.html` **nicht direkt per Doppelklick** öffnen. Die Unfalldaten werden aus `data/` geladen; dafür muss das Dashboard über **http://127.0.0.1:5010** laufen.

Nur den Browser zu öffnen startet keinen Server. Zuerst `start.command`, `start.bat` oder den passenden Terminalbefehl ausführen.

## Falls etwas nicht startet

- **„Python wurde nicht gefunden“ / „command not found“:** Python 3 installieren und das Terminal neu öffnen. Für die neue Version genügt eine aktuelle Python-3-Installation.
- **Adresse bereits belegt:** Prüfen, ob bereits ein Serverfenster läuft. Alternativ auf einem anderen Port starten:

  macOS:
  ```sh
  python3 start.py --port 5011
  ```

  Windows:
  ```bat
  py -3 start.py --port 5011
  ```

  Dann **http://127.0.0.1:5011/#overview** öffnen.
- **Browser zeigt die alte Version:** Die neue Version läuft auf **5010**, die alte auf **5006/app**. Bei Änderungen die Browserseite neu laden. `start.py` weist den Browser an, jede Datei beim Laden auf Änderungen zu prüfen (`Cache-Control: no-cache`). Fehlt nach einem `git pull` trotzdem ein Diagramm (z. B. neue Bedienelemente, aber leere Fläche), den Server neu starten und einmal **Strg+Umschalt+R** (macOS: **Cmd+Shift+R**) drücken.
- **Keine Verbindung:** Das Serverfenster muss offen sein. Eine Fehlermeldung dort zuerst prüfen.
- **Einzelpunkte fehlen:** Einzelpunkte (mit Tooltip beim Hovern) gibt es nur bei „Accident locations“ und bei **weniger als 10.000 ausgewählten Unfällen** oder höchstens 3.000 im Ausschnitt. Ein Klick auf einen Einzelunfall filtert nicht (ein Einzelfall ist ein Beispiel, keine Kategorie). Bei Flächenfarben („Per 100k“ / „Total“) werden keine Einzelpunkte gezeigt; dafür „Accident locations“ wählen. `data/coords.bin` muss vorhanden sein.
- **Unerwartete Auswahl:** Mit **Reset filters** zurücksetzen. Das löscht nur die Filter (Zeit, Ort, Fahrzeuge, Bedingungen, Wochentag/Stunde/Monat); Ansichten und Diagramm-Einstellungen (Kartenmodus, Zeitachse, Knöpfe der Diagramme, Vergleichsgruppen) bleiben. Filter und Ansicht werden lokal im Browser gespeichert.
- **Anderer Rechner:** Auf diesem Rechner ebenfalls den Server starten. `127.0.0.1` bezeichnet immer den gerade verwendeten Rechner.

## Daten und Bedienung

Eine Zeile entspricht einem Unfall. Die Daten umfassen 1.543.799 Unfälle von 2020 bis 2025 aus den originalen Jahresdateien des Unfallatlas; Bundesland und Kreis stammen aus den amtlichen Kennnummern. Fahrzeugflags beschreiben beteiligte Verkehrsarten, keine Fahrzeuganzahlen. Der Tag stammt aus der Unfallnummer, die Stunde aus `USTUNDE`; Minuten sind nicht verfügbar.

Karten-, Monats-, Kategorie- und Kombinationsauswahlen wirken seitenübergreifend. Filter lassen sich rechts einzeln über **×** oder gemeinsam mit **Reset filters** entfernen. Die beiden Vergleichsgruppen sind eigene Vergleichseinstellungen; ein Filterreset behält ihre Definitionen bei.

## Nur für die Entwicklung

Diese Schritte sind **nicht zum Öffnen nötig**:

- **Datenaufbau** aus den Unfall-CSVs in `../Setup/raw/unfallatlas/` und den Referenzdateien in `../Setup/reference-data/` (Reihenfolge einhalten, jeweils im Ordner `dashboard-neu`):

  ```sh
  python build_regions.py     # 04-kreise.xlsx        -> data/regions.json            (nur Standardbibliothek)
  python build_accidents.py   # unfallatlas/<Jahr>/   -> ../Setup/work/accidents-2020-2025.csv
  python build_bin.py         # CSV + regions     -> data/accidents.json/.bin, data/coords.bin
  python build_geography.py   # vg2500/*.gpkg.zip     -> data/districts.json, geography.js (braucht shapely ≥ 2.1)
  python verify_data.py       # prüft alle erzeugten Dateien gegen das Parquet
  ```

  Benötigt werden pandas, numpy und für die Kartenaufbereitung shapely (z. B. in `Setup/.venv`). PyArrow ist nur für extern archivierte Parquet-Dateien optional.
- `build_geography.py` erzeugt **Kreis- und Ländergrenzen aus einer amtlichen Quelle**: `../Setup/reference-data/vg2500/vg2500_12-31.utm32s.gpkg.zip`, BKG, Verwaltungsgebiete 1:2.500.000 (VG2500), Stand 31.12.2025, **© GeoBasis-DE / BKG (2025), Datenlizenz Deutschland – Namensnennung – Version 2.0**, Download https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/aktuell/.
  - Das GeoPackage (eine SQLite-Datenbank) wird direkt aus der ZIP-Datei gelesen, Ebene `vg2500_krs` (400 Kreise, Feld `AGS` = Kreisschlüssel). Das Skript bricht ab, wenn die Kreisschlüssel nicht genau denen in `data/regions.json` entsprechen.
  - Alle Kreise werden gemeinsam vereinfacht (`shapely.coverage_simplify`, 120 m): Nachbarkreise behalten exakt dieselbe Grenzlinie, ohne Lücken oder Überlappungen. Die Bundesländer entstehen als Vereinigung ihrer Kreise, Länder- und Kreisgrenzen passen dadurch genau aufeinander.
  - Umrechnung von UTM-Zone 32 (EPSG:25832) in Längen-/Breitengrad mit der Krüger-Reihe direkt im Skript (keine zusätzliche Bibliothek). Abgleich mit 200.000 Unfällen, deren Ort in beiden Systemen vorliegt: Abweichung höchstens 1 mm.
  - Ausgabe: `data/districts.json` (864 KB, komprimiert ~220 KB; wird erst beim Umschalten auf Kreise geladen) und `geography.js` (Länder, 220 KB). Die Grenzen dienen nur der Darstellung; Unfälle werden über die Kennnummern zugeordnet.
  - Die früheren Ländergrenzen (`bundeslaender.geojson` aus isellsoap/deutschlandGeoJSON) werden nicht mehr verwendet.
- `verify_data.py` vergleicht die Browser-Dateien unabhängig von den Build-Skripten mit der Unfalltabelle: Anzahlen pro Tag, Land, Kreis, Schwere, Licht, Straße, Stunde, Unfallart/-typ, Wochentag, Fahrzeugkombination, Stunde × Wochentag, Kreis × Tag, dieselben Koordinaten, Referenzwerte und Kartennamen. Fehlercode 1 bei einer fehlgeschlagenen Prüfung. Die Rechenlogik im Browser wird nicht automatisch getestet (siehe `TEAM.md`, Abschnitt Prüfungen).

### Regionaldaten: Bevölkerung und Fläche (`data/regions.json`)

Grundlage zum Normalisieren, z. B. „Unfälle pro 100.000 Einwohner“ oder „pro km²“, auf Ebene der Bundesländer und Kreise. Gemeinden werden bewusst nicht verwendet. Das Dashboard lädt die Datei beim Start mit (`DATA.regions`, siehe „Laden und Filtern im Browser“).

```sh
python build_regions.py
```

- **Quelle:** `../Setup/reference-data/04-kreise.xlsx`, Destatis-Gemeindeverzeichnis (GV-ISys), Tabelle „Kreisfreie Städte und Landkreise nach Fläche, Bevölkerung und Bevölkerungsdichte“, **Stichtag 31.12.2024, Bevölkerung auf Grundlage des Zensus 2022**. Download: https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/_inhalt.html
- **Rohdaten:** `../Setup/reference-data/` enthält nur Originaldateien. Sie werden nie von Hand verändert; alles Abgeleitete entsteht per Skript.
- **Nur Standardbibliothek:** Das Skript liest die `.xlsx` direkt als ZIP/XML, es braucht weder pandas noch openpyxl.
- **Ein Stichtag für alle Jahre:** Für 2020–2025 wird dieselbe Bevölkerung verwendet. Die Bevölkerung pro Kreis ändert sich in diesem Zeitraum meist nur um 1–2 %. Ältere Fortschreibungen beruhen noch auf dem Zensus 2011 (ca. 1,4 Mio. Einwohner mehr) und werden deshalb nicht gemischt.
- **Inhalt:**
  - `kreise`: 400 Kreise, Schlüssel = 5-stelliger Kreisschlüssel (z. B. `09162` = München). Je Kreis `name`, kurzes `label`, `type`, `kreisfrei` (Kreisfreie Stadt oder Stadtkreis), `land`, `nuts3`, `area_km2`, `population`.
  - `laender`: 16 Bundesländer, Schlüssel = 2-stellige Länderkennung (`01`–`16`). Einwohner und Fläche sind die Summe ihrer Kreise. Die Einwohnerzahlen stimmen exakt mit `../dashboard-alt/data/population-2024.json` überein.
  - `meta`: Quelle, Stichtag, Zensus-Basis, Gesamtbevölkerung (83.577.140).
  - `key_remap`: Regeln, mit denen Kreisschlüssel aus den Unfalldaten auf diese 400 Kreise abgebildet werden (siehe unten).
- **Prüfungen:** Das Skript bricht ab, wenn nicht genau 16 Länder und 400 Kreise gefunden werden, die Bevölkerung nicht auf dem Zensus 2022 beruht oder die Umschlüsselungen nicht zur Tabelle passen.

**Zuordnung von Unfällen zu Kreisen.** Der Kreisschlüssel eines Unfalls lautet `ULAND` (2 Stellen) + `UREGBEZ` (1) + `UKREIS` (2, mit führender Null), z. B. `12` `0` `68` → `12068`. Gezählt und normalisiert wird über diese amtlichen Kennnummern; die Koordinaten dienen nur der Darstellung auf der Karte. Drei Sonderfälle, festgehalten in `key_remap`:

| Unfalldaten | → regions.json | Grund |
| --- | --- | --- |
| `11001`–`11012` (Berliner Bezirke) | `11000` Berlin | Berlin ist in der Bevölkerungstabelle ein einziger Kreis, die Unfälle sind nach Bezirken kodiert. |
| `02…` (Hamburger Bezirke/Ortsteile, z. B. `02112`, `02405`) | `02000` Hamburg | wie Berlin |
| `16056` Eisenach | `16063` Wartburgkreis | Eisenach ist seit 1.7.2021 nicht mehr kreisfrei und gehört zum Wartburgkreis. Betrifft rund 226 Unfälle aus 2020/21. |

Großstädte, die nicht kreisfrei sind (z. B. Hannover in der Region Hannover, Aachen in der Städteregion Aachen, Saarbrücken im Regionalverband Saarbrücken, Göttingen, Neuss, Paderborn), erscheinen nur als Teil ihres Kreises.

Die bisherige `Unfallatlas_2020-2025_final.csv` enthält kein `ULAND`; dort wurde das Bundesland über die Koordinaten bestimmt (`assign_states()` in `dashboard-alt/data_model.py`), was an Grenzen und Küsten zu Fehlzuordnungen führt. Mit den originalen Jahresdateien (nächster Abschnitt) erhalten alle Unfälle einen gültigen Kreis.

### Unfalldaten aus den Originaldateien zusammenführen (`build_accidents.py`)

```sh
python build_accidents.py
```

Liest die sechs Jahresdateien des Unfallatlas und schreibt eine einheitliche Tabelle nach `../Setup/work/accidents-2020-2025.csv` (geprüfte Grundlage für alle weiteren Build-Schritte, ca. 25 s). Die CSV wird lokal erzeugt und von Git ignoriert. Vollständige Originaldateien gehören nach `../Setup/raw/unfallatlas/`. Der Standardablauf benötigt kein Parquet. Für zusätzliche Jahre müssen auch die Zeitsteuerung und Tests des Dashboards angepasst werden. Daraus erzeugt `build_bin.py` die Dateien für den Browser.

**Ablage der Originale** (Downloads von https://unfallatlas.statistikportal.de/, unverändert):

```
../Setup/raw/unfallatlas/<Jahr>/<Originaldatei>.csv|.txt  (+ schema.ini)
```

Das Skript nimmt pro Jahresordner genau eine `.csv`- oder `.txt`-Datei und prüft, dass `UJAHR` zum Ordnernamen passt.

**Unterschiede zwischen den Jahresdateien**, die das Skript ausgleicht (alle Spalten werden über den Namen gelesen, nicht über die Position):

| Unterschied | Behandlung |
| --- | --- |
| Spaltenreihenfolge variiert; ID-Spalte heißt `OBJECTID`, `OID_` oder fehlt (2025) | nur benötigte Spalten nach Namen; laufende ID wird verworfen |
| 2020: `STRZUSTAND` statt `IstStrassenzustand` | umbenannt |
| 2021 als `.txt`; Kodierung teils ASCII, teils UTF-8 mit BOM | `.csv`/`.txt`, Lesen mit `utf-8-sig` |
| führende Nullen fehlen teilweise (`1` statt `01`) | Schlüssel auf feste Länge aufgefüllt |
| Dezimalkomma in Koordinaten | in Dezimalpunkt umgewandelt |
| `PLST` (Plausibilisierungsstufe des Unfallorts) erst ab 2023 | nicht übernommen, wird nicht gebraucht |

**Tagesdatum aus der Unfallnummer.** Der Unfallatlas veröffentlicht nur Jahr, Monat, Wochentag und Stunde. Der Tag steckt in der Unfallnummer `UIDENTSTLAE`: Stellen 1–2 Land, 3–4 Jahr (zweistellig), 5–6 Monat, 7–8 Tag, z. B. `12200116…` → Brandenburg, 16.01.2020. Das Datum wird gegen die amtlichen Felder geprüft: Land = `ULAND`, Jahr = `UJAHR`, Monat = `UMONAT` und Wochentag = `UWOCHENTAG`.

- 1.543.799 von 1.543.886 Unfällen (99,994 %) bestehen alle vier Prüfungen.
- **87 Unfälle widersprechen sich** (Wochentag 83×, Monat 40×, Jahr 4×, mehrfach möglich). Welche Angabe falsch ist, lässt sich nicht entscheiden; sie werden **verworfen**.
- Abgleich mit der alten `final.csv` (1.537.916 eindeutig zuordenbare Unfälle): Ihr `Date` stammt aus derselben Unfallnummer und ist in allen geprüften Fällen identisch.

**Unfallnummern NRW 2021.** In dieser Datei wurden die 20-stelligen Nummern als Zahl gespeichert: Die führende Null fehlt und alle Nummern enden auf `000`, weil die hinteren Stellen gerundet sind (z. B. `5211108500650150000`). Das Skript füllt die Null auf; das Datum in den vorderen Stellen ist nicht betroffen und besteht die Prüfungen. Die Nummer ist dadurch aber nicht eindeutig (1.691 Unfälle teilen sich eine Nummer mit einem anderen) und wird deshalb nicht in die Ausgabe übernommen. Alle übrigen NRW-Angaben sind unberührt.

**Ergebnis:** **1.543.799 Unfälle** (2020: 237.983, 2021: 238.811, 2022: 256.477, 2023: 269.037, 2024: 268.502, 2025: 272.989), keine leeren Werte. Alle Codes liegen im Wertebereich der Datensatzbeschreibung, alle Koordinaten in Deutschland, **alle Unfälle haben einen gültigen Kreis** aus `regions.json` (114.818 davon über `key_remap`: Berliner und Hamburger Bezirke, Eisenach). Gegenüber der alten `final.csv` (1.543.673) kommen 213 Unfälle hinzu, die dort entfernt worden waren, weil sie in allen dort enthaltenen Merkmalen einem anderen glichen; sie haben eigene Unfallnummern und werden behalten.

**Spalten der Ausgabe** (wie die alte `final.csv`, nur `ULAND` + `KREIS` statt `UREGBEZ` + `UKREIS`):

```
ULAND;KREIS;UGEMEINDE;UJAHR;UMONAT;USTUNDE;UWOCHENTAG;UKATEGORIE;UART;UTYP1;ULICHTVERH;IstStrassenzustand;IstRad;IstPKW;IstFuss;IstKrad;IstGkfz;IstSonstige;XGCSWGS84;YGCSWGS84;Date
```

- `ULAND`: 2-stellig mit führender Null (`01`–`16`), Text.
- `KREIS`: 5-stelliger Kreisschlüssel = `ULAND` + `UREGBEZ` + `UKREIS`, nach `key_remap` umgeschlüsselt; passt direkt zu `regions.json`. `UREGBEZ` allein wird nicht übernommen, weil er im Kreisschlüssel steckt; `UKREIS` ohne `UREGBEZ` wäre nicht eindeutig (z. B. `09162` München und `09262` Passau).
- `UGEMEINDE`: 3-stellig, Text; nur zusammen mit `KREIS` eindeutig.
- `Date`: Datum aus der Unfallnummer (geprüft, s. o.).
- Übrige Spalten wie in der Datensatzbeschreibung; `UWOCHENTAG` 1 = Sonntag.

Das Bundesland ergibt sich hier aus `ULAND`, nicht mehr aus den Koordinaten. Die Koordinaten sind nur noch für die Kartendarstellung gedacht.

### Browser-Daten im Spaltenformat (`build_bin.py`)

```sh
python build_bin.py
```

Schreibt aus `../Setup/work/accidents-2020-2025.csv` und `data/regions.json` die Dateien, die das Dashboard lädt (ersetzen die früheren `data.js` und `points/`). Benötigt pandas und numpy.

| Datei | Größe (gzip) | Inhalt |
| --- | --- | --- |
| `data/accidents.json` | 9 KB | Beschreibung: Anzahl, Spalten mit Typ, Byte-Position und Codes, Kreis- und Länderschlüssel, Prüfwerte |
| `data/accidents.bin` | 20,1 MB (4,3 MB) | 11 Merkmale, **spaltenweise**: erst alle Werte der ersten Spalte, dann alle der zweiten … |
| `data/coords.bin` | 12,4 MB (10,3 MB) | Längen- und Breitengrad (`float32`), nur für die Karte |

**Prinzip:** Unfall *i* steht in jeder Spalte an Position *i* (auch in `coords.bin`). Eine Spalte wird im Browser ohne Umwandlung als Typed Array verwendet:

```js
const meta = await (await fetch('data/accidents.json')).json();
const buffer = await (await fetch('data/accidents.bin')).arrayBuffer();
const severity = new Uint8Array(buffer, meta.columns.severity.offset, meta.count);
```

Alle Zahlen sind little-endian. Spalten mit 2 Byte stehen vorn, damit jede Spalte an einer durch ihre Größe teilbaren Position beginnt (Voraussetzung für Typed Arrays). Die Unfälle sind nach Tag und Kreis sortiert; die Reihenfolge hat sonst keine Bedeutung.

| Spalte | Typ | Inhalt |
| --- | --- | --- |
| `day` | uint16 | Tage seit 01.01.2020 (0 … 2191) |
| `kreis` | uint16 | Index in `meta.kreise` (5-stelliger Kreisschlüssel → `regions.json`) |
| `land` | uint8 | Index in `meta.laender` (`01` … `16` → `regions.json`) |
| `severity` | uint8 | `UKATEGORIE` 1–3 |
| `light` | uint8 | `ULICHTVERH` 0–2 |
| `surface` | uint8 | `IstStrassenzustand` 0–2 |
| `vehicles` | uint8 | Bitmaske der `Ist…`-Spalten: 1 PKW, 2 Rad, 4 Fuß, 8 Krad, 16 Güterkraftfahrzeug, 32 Sonstige (wie bisher) |
| `hour` | uint8 | `USTUNDE` 0–23 |
| `weekday` | uint8 | **Montag = 0 … Sonntag = 6** (umgerechnet aus `UWOCHENTAG`, dort 1 = Sonntag) |
| `kind` | uint8 | `UART` 0–9 |
| `type` | uint8 | `UTYP1` 1–7 |

Das Skript liest die geschriebenen Dateien anschließend wie der Browser wieder ein und vergleicht jede Spalte mit der Tabelle. `accidents.json` enthält unter `checks` die Unfälle pro Jahr und pro Bundesland als Referenz für Tests, außerdem `laender_names` (Ländernamen in der Reihenfolge von `land`).

### Laden und Filtern im Browser (`shared/data.js`)

- `loadAccidents(base)` lädt `accidents.json`, `accidents.bin` und `regions.json` einmal beim Start (in `bootstrap()` in `app.js`) und liefert jede Spalte als Typed Array (`data.day`, `data.kreis`, `data.severity` …). `data.loadCoords()` lädt `coords.bin` erst, wenn die Karte im Scatterplot-Modus Punkte braucht.
- `data.regions` enthält Einwohner und Fläche, bereits auf die Indizes der Unfalldaten ausgerichtet: `regions.kreise.population[k]` gehört zum Kreis mit `data.kreis === k`, `regions.laender.population[l]` zum Land mit `data.land === l`. Dazu Namen (`kreise.label`, `kreise.name`, `laender.name`), `kreise.type`, `kreise.kreisfrei`, `kreise.land`, Flächen und die Quellenangabe `regions.meta`. Fehlt in `regions.json` ein Schlüssel, den die Unfalldaten verwenden, bricht das Laden mit einer Fehlermeldung ab.
- `createFilter(data, state)` übersetzt die gemeinsamen Filter in kleine Nachschlagetabellen und liefert `fail(i)`: ein Bitfeld der Filter, die Unfall *i* **nicht** erfüllt (Bits in `FILTER`, z. B. `FILTER.REGIONS`). „Passt, wenn man das Bundesland ignoriert“ ist dann `(fail(i) & ~FILTER.REGIONS) === 0`. Regeln wie bisher: ODER innerhalb einer Dimension, UND zwischen Dimensionen. Der Zeitraum (`state.from` … `state.to`) ist kein Bit: Da die Unfälle nach Tag sortiert sind, werden nur die Unfälle von `filter.start` bis `filter.end` durchlaufen.
- `calculate()` in `app.js` läuft einmal über die Unfälle im Zeitraum und füllt `current` mit denselben Feldern wie bisher (`total`, `regions`, `heatContext`, `weekdayHour`, `combinations`, Gruppen- und Kategoriereihen …). Seiten lesen weiterhin nur `current`. Neu: `current.kreise` (Unfälle pro Kreis mit allen Filtern, Index wie `data.kreisKeys`). Seitenmodule erhalten über `ctx` außerdem `DATA`, `FILTER` und `createFilter()`.
- **Prüfung beim Umbau:** Die alten Unfalldaten wurden ins neue Format umgewandelt; für 14 Filterkombinationen (Zeitraum, Monate, Jahre, Länder, Kategorien, Kombinationen, Wochentag/Monat/Stunde, Gruppen, alle Zeitachsen, Hour × weekday) lieferte die neue `calculate()` exakt dieselben Ergebnisse wie die alte, ebenso der Scatterplot in 3 Fällen. Eine Berechnung dauert typischerweise 50–140 ms.


## Farbregeln (`shared/colors.js`)

Alle Farben stehen an einer Stelle, `shared/colors.js`; Seiten lesen sie über `ctx.COLORS` bzw. `ATTRIBUTES[...].colors`. Die Datenfarben stammen aus Paul Tols farbenblind-sicherem Schema **„bright“** (https://sronpersonalpages.nl/~pault/, Fig. 1): `#4477AA` blau (bei uns ersetzt durch unser Kartenblau `#397cd2`) · `#EE6677` rot · `#228833` grün · `#CCBB44` gelb · `#66CCEE` hellblau · `#AA3377` lila · `#BBBBBB` grau.

Regeln: **Blau `#397cd2` (unser Kartenblau statt Tols `#4477AA`) = Standardfarbe · Orange `#c66d16` = nur Auswahl · Bernstein `#e3b341` = Datenwarnung · eine gemeinsame 3-Farben-Palette für alle geordneten Merkmale, nach Rolle: Normalfall = blau · Zwischenstufe = lila · kritischster Fall = rot.**

| Palette | Farben |
|---|---|
| Menge (Karte, beide Heatmaps) | `quantity(t)` = `hsl(215 65% 96 % → 41 %)`, die eigene Kartenskala (nicht aus Tol) |
| Standardfarbe (Datenlinien, Balken) | `#397cd2` |
| Bedienelemente (Buttons, Kalender, Links) | `--blue` = `#2f6fcc` in `styles.css` (UI-Farbe, keine Datenfarbe) |
| Auswahl · Warnung | `#c66d16` · `#e3b341` |
| Rollen (`ROLE`) | Normalfall `#397cd2` blau · Zwischenstufe `#AA3377` lila · kritisch `#EE6677` rot |
| Schwere (killed · serious · slight) | rot · lila · blau |
| Licht (day · twilight · dark) | blau · lila · rot |
| Straße (dry · wet · winter) | blau · lila · rot |
| Kreistyp (Stadt · Landkreis) | `#397cd2` blau · `#228833` grün |
| Besser/schlechter (7 Klassen) | `#2166ac` … `#f7f7f7` … `#b2182b` (ColorBrewer *RdBu*, umgekehrt) |
| Gruppen / Vergleichslinien | Tol bright in Standardreihenfolge: `#397cd2` · `#EE6677` · `#228833` · `#CCBB44` · `#66CCEE` |
| Fahrzeugarten (car · bicycle · pedestrian · motorcycle · goods · other) | die fünf Gruppenfarben + `#BBBBBB` grau für „Other“ (`ATTRIBUTES.vehicles.colors`; derzeit färbt kein Diagramm nach Fahrzeugart) |
| Vergleich „alle Unfälle“ (Vehicle-Seite, kleine Diagramme) | `#8b98aa` grau (Tols Grau wäre als Linie zu hell) |

Verwendung: Karte und Heatmaps = Menge; Timeline „By …“ und die unteren UpSet-Diagramme = Rollenpalette; Two groups (Time-Seite) = Gruppenfarben; Fingerprint (Vehicle-Seite) = Rollenpalette (häufiger = rot, seltener = blau, kein klarer Unterschied = grau); Ranking (Bubble Chart, Rangliste, Bump Chart) = Kreistyp, gewählte Kreise orange umrandet.

Begründung der Abweichungen von Tol: Statt Tols Blau `#4477AA` nehmen wir das etwas kräftigere Kartenblau `#397cd2`, damit Karte, Heatmaps und Linien dasselbe Blau haben. Die geordneten Merkmale bekommen bewusst verschiedene Farbtöne statt einer Hell-dunkel-Abstufung: Als dünne Linien in der Timeline wären Helligkeitsstufen kaum zu unterscheiden; die Reihenfolge zeigen die Rollen (blau = normal → rot = kritisch) und die Legende.

Bekannte Grenzen (geprüft mit OKLab-ΔE und Farbsehschwäche-Simulation): Die Datenfarben untereinander sind farbenblind-sicher (Rollen blau/lila/rot: schlechtestes Paar ΔE 14,5; Stadt/Landkreis ΔE 23). Das Auswahl-Orange ist bewusst nicht mit allen Datenfarben farbenblind-sicher (z. B. bei Protanopie fast gleich wie das Landkreis-Grün, nahe am Rot `#EE6677`). Die Auswahl ist trotzdem erkennbar: als Rahmen, Chip in der Filterleiste und durch Abblenden der übrigen Elemente. Gelb `#CCBB44`, Hellblau `#66CCEE` und Grau haben gegen Weiß nur Kontrast ~1,8–1,9; Beschriftungen stehen immer in Textfarbe.

## Karte: Unfälle pro Einwohner

Die Karte zeigt standardmäßig Flächenfarben nach **Unfällen pro 100.000 Einwohner und Jahr**. Eine Knopfgruppe „Map shows“ wählt **Per 100k residents | Total | Accident locations**; intern sind das weiterhin `state.mapMode` (`'choropleth'` | `'scatter'`) und `state.mapMeasure` (`'perCapita'` | `'count'`), gespeichert wie bisher. Ohne Normalisierung wäre die Karte vor allem eine Bevölkerungskarte (NRW und Bayern am dunkelsten).

- Rate = Unfälle der aktuellen Auswahl im Land / Einwohner (31.12.2024, `DATA.regions`) × 100.000 / Jahre des gewählten Zeitraums. Die Jahre ergeben sich aus den ausgewählten Tagen / 365,25; dadurch bleiben die Werte bei gefiltertem Zeitraum vergleichbar. Bei kurzen Zeiträumen ist es eine hochgerechnete Jahresrate (z. B. Juli 2024 höher als das Jahresmittel, weil im Sommer mehr Unfälle passieren).
- **Stufenlose Skala (Länder und Kreise):** Raten vom niedrigsten zum höchsten Gebiet, absolute Zahlen mit Wurzelskala ab 0; die Legende zeigt beide Endwerte (ohne Filter: Länder 240–372, Kreise 177–520). So bleibt jedes Gebiet einzeln ablesbar (z. B. Thüringen klar am niedrigsten).
- **Keine Farbklassen:** Quantile und Jenks (Auswahl „Colour scale“) sind entfernt. Klassen trennen ähnliche Werte an willkürlichen Grenzen (300 und 305 in verschiedenen Klassen), Jenks wechselte zudem je nach Filter die Klassenzahl. Die Kreisskala wird immer über alle Kreise berechnet, auch wenn nur einige ausgewählt sind. `shared/jenks.js` wird von der Karte nicht mehr benutzt (nur noch vom Test `tests/filter-union-jenks.test.mjs`).
- **Zu wenige Fälle:** Pro Einwohner werden Flächen mit weniger als **5** Unfällen der aktuellen Auswahl grau gezeichnet und nicht in die Skala einbezogen (`MIN_CASES` in `map.js`); Der Tooltip der Fläche weist darauf hin; oben rechts erscheint dann ein gelbes „!“, das sagt, wie viele Flächen grau sind und warum. Beispiel tödliche Unfälle 2024: 229 von 400 Kreisen eingefärbt. Bei 5 Fällen ist eine Rate noch grob (Zufallsschwankung etwa ±45 %), bei 1–2 Fällen wäre sie reiner Zufall. Für absolute Zahlen gilt die Grenze nicht. Die Rangliste auf der Ranking-Seite verwendet weiterhin 20 Fälle, weil dort einzelne Plätze verglichen werden.
- Der Tooltip eines Landes zeigt Unfälle, Einwohner und Rate.
- Der Scatterplot („Accident locations“) bleibt unnormalisiert.
- **Bedienleiste:** immer einzeilig mit fester Höhe, damit die Karte beim Umschalten nicht kleiner wird. Passen die langen Beschriftungen nicht, nutzt `map.js` kurze („Per 100k“, „Locations“; Klasse `is-compact`).
- Hinweis zur Deutung: Pro Einwohner erscheinen Stadtstaaten und Länder mit viel Durchgangs- und Pendlerverkehr höher, weil dort Menschen verunglücken, die woanders wohnen.

## Ranking: Sind dünn besiedelte Kreise sicherer?

Bubble Chart auf der Seite **Ranking** (`pages/ranking/`, D3), eine Blase je Kreis (400 Landkreise und kreisfreie Städte):

- **x:** Einwohner pro km² (`DATA.regions.kreise`), logarithmisch, weil die Dichte von etwa 35 bis 4.800 reicht.
- **y:** Unfälle pro 100.000 Einwohner und Jahr in der aktuellen Auswahl, Jahre wie bei der Karte aus dem gewählten Zeitraum. Umschalter: alle Unfälle / mit Getöteten oder Schwerverletzten / mit Getöteten (zusätzlich zu den gemeinsamen Filtern; Zustand nur auf der Seite, nicht gespeichert).
- **Blasenfläche:** Einwohner (`d3.scaleSqrt`). Absolute Unfallzahlen wären keine zusätzliche Information, da sie Rate × Einwohner sind.
- **Farbe:** kreisfreie Stadt (blau `#397cd2`) / Landkreis (grün `#228833`, Tol bright), `COLORS.DISTRICT_TYPE`; siehe „Farbregeln“. Gewählte Kreise haben einen orangen Rahmen.
- **Beschriftung:** nur wenige Kreise (höchste Rate, die zwei größten Kreise, nächsthöchste Raten); überlappende Beschriftungen werden ausgeblendet. Gleichnamige Kreise erhalten den Zusatz „(city)“ bzw. „(rural district)“, z. B. München, Rosenheim, Oldenburg.
- **Begriffe im UI (englisch, Namen bleiben deutsch):** *City* = kreisfreie Stadt (auch Stadtkreis, `kreisfrei: true`), *Rural district* = Landkreis (auch Kreis, Regionalverband); *District* = alle 400 Kreise. Auch der Tooltip zeigt nur noch *City* / *Rural district* statt des amtlichen Typs.
- **Hover:** Voronoi-Flächen als Trefferzone (es genügt, der Blase am nächsten zu sein); Tooltip mit Rate, Anzahl, Einwohnern, Dichte und Kreisart.
- **Unter dem Diagramm:** Korrelation zwischen log(Dichte) und Rate (Pearson r) für die aktuelle Auswahl.

Ergebnis ohne Filter: Bei allen Unfällen kaum Zusammenhang (r = 0,15), bei Unfällen mit Getöteten ein starker negativer (r = −0,83): Auf dem Land passieren pro Einwohner ähnlich viele Unfälle, sie enden aber etwa dreimal so oft tödlich. Kleine Kreise haben wenige tödliche Unfälle; ihre Raten schwanken daher stärker.

## Ranking: Welche Kreise sind am gefährlichsten?

Zweites Panel auf der Seite **Ranking** (rechts neben dem Bubble Chart, unter 1.100 px Breite darunter): horizontale Balken für die 15 Kreise mit dem höchsten oder niedrigsten Wert in der aktuellen Auswahl.

- **Messgröße** (Auswahlliste): Unfälle pro 100.000 Einwohner und Jahr; nur mit Getöteten oder Schwerverletzten; nur mit Getöteten; **Anteil der Unfälle mit Getöteten** (in %, unabhängig von der Einwohnerzahl und daher nicht vom Pendlerverkehr verzerrt).
- **Umschalter:** alle Kreise / nur kreisfreie Städte / nur Landkreise; höchste / niedrigste Werte. Einstellungen gelten nur auf der Seite und werden nicht gespeichert.
- **Mindestzahl:** Ein Kreis wird nur eingestuft, wenn er mindestens 20 Unfälle der gemessenen Art hat (`MIN_CASES` in `ranking.js`); sonst entscheiden einzelne Unfälle über den Platz. Bei „mit Getöteten“ betrifft das ohne Filter 100 von 400 Kreisen; die Beschriftung unter dem Diagramm nennt die Zahl.
- **Darstellung:** Rang, Name, Balken (4 px abgerundetes Ende, Farbe wie im Bubble Chart), Wert am Balkenende. Die ganze Zeile ist Trefferfläche für den Tooltip (Wert, Anzahl, Einwohner, Kreisart); der Kreis wird zugleich im Bubble Chart hervorgehoben.
- Beide Diagramme verwenden dieselben Zählungen pro Kreis (`districtCounts()` in `ranking.js`), die bei jeder Filteränderung einmal berechnet werden.

Beispiele ohne Filter: höchste Rate Memmingen (520 pro 100.000 und Jahr); höchster Anteil tödlicher Unfälle Hildburghausen (2,8 %), niedrigster Essen (0,27 %).

## Ranking: Sind jedes Jahr dieselben Kreise vorne? (Bump Chart)

Drittes Panel der Seite, volle Breite unter den beiden anderen (`pages/ranking/bump.js`, D3; eingebunden in `ranking.js`). Die Seite scrollt; die Überschrift des Panels ist ohne Scrollen sichtbar.

- **Linien:** Rang jedes Kreises in jedem vollständigen Kalenderjahr des gewählten Zeitraums (Rang 1 oben). Gezeigt werden die Top 15 des letzten Jahres und zusätzlich alle als Filter gewählten Kreise. Farbe = kreisfreie Stadt oder Landkreis.
- **Eigene Knöpfe** (unabhängig von der Rangliste): All accidents | Killed or seriously injured, All | Cities | Rural districts und der Pfeil-Knopf für höchste/niedrigste zuerst. Tödliche Unfälle werden nicht angeboten, weil pro Jahr nur 4–7 Kreise 20 Fälle erreichen. Reset filters lässt die Knöpfe unverändert.
- **Mindestzahl:** wie in der Rangliste 20 Unfälle der gemessenen Art, aber **pro Jahr**. Darunter hat die Linie eine Lücke. Erreichen in einem Jahr weniger als 15 Kreise die Mindestzahl (z. B. bei sehr feinen Filtern), wird statt des Diagramms ein Hinweis gezeigt. Fehlen Kreise, erscheint oben rechts das gelbe „!“ mit Details.
- **Filter:** alle gemeinsamen Filter außer Ort (jeder Kreis wird eingeordnet) und Jahres-/Monatsauswahl (das Diagramm zeigt die Jahre selbst). Wochentag, Stunde und Kalendermonat gelten für alle Jahre gleich. Weniger als zwei vollständige Jahre im Zeitraum: Hinweis statt Diagramm.
- Ränge unter 30 liegen auf der untersten Linie („> 30“); damit hat jeder Rang genug Platz, dass die Namen rechts neben ihren Punkten stehen. Hover zeigt Rang, Wert und Anzahl, markiert den Kreis auch im Bubble Chart und in der Rangliste; Klick setzt den Kreisfilter.
- Lesehilfe unter dem Diagramm: wie viele der Top 15 des letzten Jahres schon im ersten Jahr in den Top 15 waren (ohne Filter: 9 von 15 zwischen 2020 und 2025).

## Time & categories: Hat ein Zeitraum die Unfallzahl verändert? (Event check)

Erstes Panel der Seite **Time & categories** (`pages/time/event.js`, D3; eingebunden in `time.js`). Ereignis = der gewählte Zeitraum des Dashboards (Datumsfelder, Kalender oder Vorlage), höchstens 100 Tage. Gezeigt wird er mit 2 / 4 / 6 Wochen davor und danach.

Ist kein kurzer Zeitraum gewählt (Standard: ganzer Datenbestand), zeigt das Panel als **Beispiel** die letzte Weihnachtszeit mit vollständigem Umfeld (24.12.2024–01.01.2025, −53 % gegenüber einer normalen Woche) – ausgegraut und ohne Tooltips; statt der Zusammenfassung steht über dem Diagramm eine graue Leiste „EXAMPLE · No period selected yet – shown: … not your selection“, damit es nicht für die eigene Auswahl gehalten wird und nichts den Zeitraum verdeckt. Das Beispiel ändert den Dashboard-Filter nicht; „Use this period“ übernimmt es als Zeitraum (`EXAMPLE` in `event.js`).

Layout: Event-Panel und Gruppenvergleich haben Mindesthöhen (340 / 300 px); bei niedrigen Fenstern scrollt die Seite, statt dass Diagramme über ihre Box hinausragen.

- **Erwartung statt Durchschnitt:** erwartet(Tag) = Trend(Tag) × Wochentagsfaktor, geschätzt **nur aus den Wochen davor und danach**. Wochentagsfaktor = Mittel des Wochentags / Mittel aller Umfeldtage. Bundesweite Feiertage (Neujahr, Karfreitag, Ostermontag, 1. Mai, Himmelfahrt, Pfingstmontag, 3. Oktober, 25./26.12.; Ostern berechnet) im Umfeld werden dabei ausgelassen; regionale Feiertage sind nicht berücksichtigt.
- **Feiertage im Zeitraum** (Umschalter): **„normal days“** (Standard) erwartet sie wie einen normalen Wochentag – der Einbruch an Feiertagen zählt zum Effekt des Zeitraums („weniger als in einer normalen Woche?“). **„like Sundays“** erwartet Sonntagsniveau – nur der Effekt über die Feiertage hinaus bleibt (sinnvoll, wenn ein Feiertag nur zufällig im Zeitraum liegt).
- Trend = Gerade durch die wochentagsbereinigten Umfeldtage (berücksichtigt z. B. den Anstieg von November zu Dezember); fehlt eine Seite (Datenrand), flach.
- **Normalbereich (graues Band):** erwartet ± 2·√(φ·erwartet). φ ≥ 1 = Streuung der Umfeldtage im Verhältnis zum reinen Zufall (Wetter, Einzelereignisse); bundesweit typischerweise ≈ 10. Punkte außerhalb sind dunkel umrandet.
- **Zusammenfassung über dem Diagramm:** Summe beobachtet gegen erwartet im Zeitraum, Abweichung in %, „deutlich“ bei |z| ≥ 1,96 mit z = (O − E) / √(φ·E).
- **All years:** derselbe Zeitraum in jedem Jahr mit vollständigem Umfeld, je Jahr eigenes Modell, dann nach Tag ab Beginn summiert. Bei wiederkehrenden Vorlagen (Weihnachten, Ostern, Zeitumstellung) mit den jeweiligen Daten des Jahres, sonst gleiche Kalendertage.
- **Vorlagen** (Auswahlliste; setzen den Zeitraum des Dashboards und leeren den Jahresfilter): jährlich Weihnachten/Neujahr (24.12.–01.01.), Ostern (Karfreitag–Ostermontag), Zeitumstellung Frühjahr/Herbst (Woche ab dem Sonntag); einmalig erster Corona-Lockdown (22.03.–19.04.2020), Weihnachts-Lockdown (16.12.2020–10.01.2021), 9-Euro-Ticket (Juni–August 2022), WM-Finale 18.12.2022, EM 2024 (14.06.–14.07.2024). Weitere Vorlagen in `TEMPLATES` in `event.js`.
- **Filter:** alle gemeinsamen Filter gelten (Bundesland, Kreis, Schwere, Straßenzustand, Stunden …), außer Jahr-, Monats- und Zeitraumfilter (die Tagesreihe braucht das Umfeld). Tageszählung einmal pro Filteränderung (`dailyCounts()`).
- **Grenzen:** nur Unfälle mit Personenschaden, kein Verkehrsaufkommen – weniger Unfälle in Ferien heißen meist weniger Verkehr. Kurze Zeiträume (1 Tag) schwanken stark; „All years“ oder mehrere Bundesländer helfen.

Ergebnisse ohne Filter (mit Python aus der Parquet-Datei nachgerechnet, gleiche Werte): Weihnachten/Neujahr 2023 −47 % gegenüber einer normalen Woche (Feiertage wie Sonntag: −30 %), alle Jahre 2020–2024 −45 % (−35 %); erster Lockdown 2020 −27 %; 9-Euro-Ticket −1 % (unauffällig); EM 2024 +9 %.

## Kreisfilter

Ein Klick auf eine Blase im Bubble Chart oder eine Zeile der Rangliste filtert das **ganze Dashboard** auf diesen Kreis; ein zweiter Klick hebt den Filter auf. Mehrere Kreise werden mit ODER kombiniert und mit den übrigen Filtern mit UND. In der Sidebar erscheint ein Chip „District: …“ (einzeln entfernbar), die Auswahl wird gespeichert und bei **Reset filters** geleert.

- **Technik:** `state.kreise` (5-stellige Kreisschlüssel), Filter-Bit `FILTER.KREISE` in `shared/data.js`, Chip und Entfernen in `app.js` (`toggleKreis`, `kreisName`, `tokens`, `removeToken`).
- **Kontext bleibt sichtbar:** `current.kreise` und die Diagramme der Ranking-Seite ignorieren den Kreisfilter selbst (wie die Karte die Bundeslandauswahl): Alle Kreise bleiben sichtbar, ausgewählte sind umrandet, die übrigen abgeschwächt.
- **Karte pro Einwohner:** Mit Kreisfilter bezieht sich die Rate eines Landes auf die Einwohner der ausgewählten Kreise darin (sonst würden die Unfälle eines Kreises durch die Einwohner des ganzen Landes geteilt). Länder ohne ausgewählten Kreis bleiben hell und zeigen „No selected district in this state“.
- **Prüfung:** Ohne Kreisfilter liefert `calculate()` in vier Filterzuständen exakt dieselben Ergebnisse wie vorher. Mit Altmarkkreis Salzwedel ergibt sich überall 1.363 Unfälle, übereinstimmend mit einer unabhängigen Zählung über `DATA.kreis`.

## Karte mit D3 (`pages/overview/map.js`)

Die Karte auf Overview ist ein eigenes Modul, das `overview.js` mit `map.init()` und `map.draw()` aufruft. Vier Ebenen in `#overview-map`, alle mit derselben Projektion und demselben Zoom:

1. `svg.map-base`: Flächen – Bundesländer oder Kreise (Füllung, Tooltip, Klick über `data-overview-kind="region"` bzw. `"district"`)
2. `canvas.accident-canvas`: Scatterplot, Unfälle pro Bildschirmpixel gezählt
3. `svg.map-points-layer`: einzelne Unfälle als Kreise (unter 10.000 ausgewählten Unfällen)
4. `svg.map-borders`: Kreis- und Landesgrenzen, Umriss ausgewählter Flächen, Hover-Umriss (ohne Mausereignisse)

- **Bundesländer / Kreise:** Umschalter „States / Districts“ (`state.mapLevel`: `'states'` | `'districts'`, wird gespeichert und bleibt bei Reset erhalten). Gilt für die Flächenfarben und für die Grenzen im Scatterplot.
  - **Kreise:** 400 Flächen, Farbe nach Unfällen pro 100.000 Einwohner und Jahr (stufenlose Skala, siehe oben) oder absolut; Tooltip mit Kreis, Bundesland, Unfällen, Einwohnern und Rate. **Klick setzt den Kreisfilter** (`toggleKreis`, wie auf der Ranking-Seite); nicht ausgewählte Kreise werden schraffiert. Bei einer Bundeslandauswahl sind die Kreise außerhalb schraffiert und nicht Teil der Farbskala. Dünne Kreisgrenzen, darüber die Landesgrenzen.
  - **Bundesländer:** wie bisher; Klick setzt den Bundeslandfilter.
  - **Ortsnamen beim Zoomen** (`updateLabels()` in `map.js`, eigene SVG-Ebene `.map-labels` in Bildschirmkoordinaten, Schrift bleibt gleich groß, keine Klicks): Ländernamen ab 130 %, Kreisnamen ab 300 % (nur in der Kreisansicht, darunter dort die Ländernamen). Ankerpunkt je Fläche einmal pro Kartengröße: Schwerpunkt des größten Teilpolygons, falls er drinnen liegt (Löcher beachtet, z. B. Brandenburg um Berlin), sonst der Rasterpunkt mit größtem Randabstand. Ein Name erscheint nur, wenn er in seine Fläche passt, nicht über den Rand ragt, keinen wichtigeren Namen (mehr Einwohner) überlappt und nicht unter Lupe, Zoom-Knöpfen oder Minimap liegt. Ist bei starkem Zoom kein Ankerpunkt im Bild, steht oben der Name der Fläche unter der Kartenmitte. ~1–4 ms pro Zoomschritt.
  - **Minimap:** unten links, nur bei Zoom über 100 %: Umriss Deutschlands (Länder) und der sichtbare Ausschnitt als oranges Rechteck – nur zur Orientierung, nicht anklickbar (`updateMinimap()` in `map.js`, nutzt die ungezoomten Kartenkoordinaten, zugeschnitten auf Deutschlands Umriss – hochkant, ohne leere Ränder; Ausschnitt = inverse Zoom-Transformation, außerhalb Deutschlands abgeschnitten, mindestens 8 px groß, damit er auch bei 8.000 % sichtbar bleibt). Statuszeile unter der Karte (`setStatus(count, hint)`): links die Zählung („N accidents“, beim Zoomen „· M in view“), rechts der Hinweis, was man gerade tun kann („Click a state/district to filter“, „Zoom in or filter for single accidents“, „Hover a point for details“).
  - **Kreis suchen:** Lupe oben links in der Karte; ein Klick öffnet das Feld „Find district…“ (Vorschläge aller 400 Kreise; schließt nach der Suche, mit Escape oder bei Klick daneben). Die Kreissuche in der Sidebar (für andere Seiten) setzt nur den Filter und zoomt nie. Enter oder Auswahl setzt den Kreis als Filter, schaltet auf Kreise und zoomt hin (höchstens 1.200 %, damit die Umgebung sichtbar bleibt).
  - **Automatischer Zoom:** Wird der Kreisfilter außerhalb der Karte geändert (z. B. durch Klick in der Rangliste), zoomt die Kreiskarte beim nächsten Anzeigen auf die ausgewählten Kreise. Klicks direkt auf der Karte lösen keinen Zoom aus.
  - **Tastatur:** Nur die 16 Länder sind per Tab erreichbar; die 400 Kreise nicht (sonst bräuchte man 400 Tab-Schritte, um an der Karte vorbeizukommen). Kreise lassen sich über das Suchfeld per Tastatur auswählen.
  - **Schraffur** nicht ausgewählter Flächen behält beim Zoomen ihre Strichbreite (`patternTransform` gegen den Zoom).
  - Die Pfade aller Flächen werden einmal pro Kartengröße und Ebene berechnet, nicht bei jedem Filterwechsel.

- **Projektion:** `d3.geoTransverseMercator()` um 10,4° Ost (ähnlich UTM-Zone 32, dem amtlichen Gitter für Deutschland), mit `fitExtent` an die Panelgröße angepasst. Im Vergleich zur früheren Web-Mercator-Formel ist Deutschland im Norden weniger gestreckt.
- **Scatterplot:** Alle 1,5 Mio. Unfälle werden beim ersten Öffnen einmal projiziert (ca. 0,4 s, Maßstab 1). Die angepasste Projektion ist dieselbe, nur skaliert und verschoben; danach genügt pro Punkt eine Multiplikation.
- **Zoom:** `d3.zoom` – Knöpfe (±50 %, Prozentknopf = zurück), **Mausrad**, Ziehen bei Vergrößerung; **100–8.000 %**, die Karte lässt sich nicht aus dem Bild ziehen. Ziehen löst keinen Klick aus (mehr als 4 px Bewegung). Grenzlinien und Punkte behalten Strichstärke bzw. Größe. Der Scatterplot wird während des Zoomens nur vergrößert und am Ende **scharf neu gezeichnet**. Da die Unfallkoordinaten auf dem Straßenabschnitt liegen, zeichnen die Punkte bei starkem Zoom das Straßennetz nach (ohne externen Kartendienst). Die vereinfachten Grenzen (VG2500, ~100 m) werden ab 400 % blasser.
- **Einzelne Unfälle mit Tooltip:** alle ausgewählten Unfälle, wenn es weniger als 10.000 sind (`INTERACTIVE_LIMIT`), sonst die Unfälle im **sichtbaren Ausschnitt**, sobald es höchstens 3.000 sind (`VIEW_LIMIT`) – also nach genügend Hineinzoomen oder Filtern. Die Statuszeile nennt die Zahl im Ausschnitt. Der Tooltip zeigt jetzt auch den Kreis. Ein Klick auf einen Einzelunfall filtert nicht mehr (früher wurden Tag, Bundesland, Schwere, Licht, Straßenzustand und Fahrzeugkombination als sechs Filter gesetzt – entfernt, weil ein Einzelfall keine sinnvolle Filterkategorie ist).
- **Zeichnen des Scatterplots:** Zählung pro Bildschirmpixel in festen Zahlen-Arrays (statt `Map`), Pixel werden direkt geschrieben (`ImageData` statt eines `fillRect` je Pixel), ein Durchlauf über alle Punkte für Zählung und Ausschnitt. Ein Zoom-Schritt mit allen 1,5 Mio. Unfällen dauert ~40–80 ms statt ~115 ms. Die Statuszeile ist einzeilig (sonst würde ein Zeilenumbruch die Kartenhöhe ändern und ein Neuzeichnen auslösen).
- **Farben:** Eine Farbrampe (`RAMP` in `map.js` = `COLORS.quantity` aus `shared/colors.js`, hellblau → dunkelblau; dieselbe Skala nutzen die Heatmaps) speist die Länderfarben (`d3.scaleSequential` für Raten von Minimum bis Maximum, `d3.scaleSequentialSqrt` ab 0 für absolute Zahlen) und den Farbbalken der Legende. Beide passen dadurch immer zusammen.
- **Hover und Tastaturfokus:** `map.js` zeichnet den orangefarbenen Umriss des Landes unter dem Mauszeiger bzw. mit Fokus in der Grenzebene.
- **Neuaufbereitung der Punkte:** Der Scatterplot bereitet seine Punkte neu auf, sobald `app.js` neu gerechnet hat (`ctx.revision()`, derselbe Zähler wie `chartRevision`) oder sich die Kartengröße ändert. Neue Filter müssen dafür nirgends eingetragen werden.
- **Größe:** Die Karte misst ihre Fläche erst, nachdem die Bedienelemente darüber aktualisiert sind, und zeichnet sich bei jeder Größenänderung der Kartenfläche neu (`ResizeObserver`). Vorher wurde beim Wechsel zum Scatterplot mit der alten Höhe gezeichnet und das Bild gestreckt.
- **Gleiches Verhalten wie vorher:** Für sechs Situationen (Standard, absolute Zahlen, Bundesland gewählt, Kreisfilter, Scatterplot mit 53 Einzelpunkten, Scatterplot 2025) wurden Füllungen, Tooltips, Beschriftungen, Auswahlumriss, Statustext und alle Einzelpunkt-Tooltips vor und nach dem Umbau verglichen: identisch. Neu sind nur Projektion, Mausrad-Zoom und das scharfe Neuzeichnen.

## Kartenzoom und gemeinsamer Zeitraum
In beiden Kartenmodi kennzeichnen graue, schraffierte Bundesländer die nicht ausgewählten Länder. Die Knöpfe + und − vergrößern/verkleinern die Karte; der Prozentknopf stellt die Gesamtansicht wieder her. Im vergrößerten Zustand lässt sich die Karte mit gedrückter Maustaste verschieben. Auswahl, Punkte und Grenzen verwenden dieselbe Zoomansicht.

Zeitdiagramme zeigen den gemeinsamen gewählten Zeitraum, einschließlich Monatsauswahl, Kalenderbereich und Jahresfiltern. Die Datumseingaben und die Auswahlübersicht zeigen diesen Zeitraum ebenfalls. Nicht zusammenhängende Monate bleiben als Lücken erhalten. Die Monatskästchen erlauben eine additive Zeitauswahl; erneutes Anklicken entfernt die gewählte Periode. Auf Overview filtert die Einzelreihe „All accidents“ nach Zeit; kategorisierte Linien filtern ihre Kategorie. Die Linien auf Time & categories filtern die jeweilige Gruppe. Monthly patterns behält sein vollständiges Monats-/Jahresraster und zeigt Werte nur im Tooltip, nicht in den Kästchen.

Bei Two groups stehen Vehicle, Light, Accident severity und Road surface conditions für beide Gruppen direkt über dem Diagramm. Die Linien werden über die Legenden und Gruppeneinstellungen zugeordnet; direkte Beschriftungen an den Linienenden sind entfernt.

## Stabilität der Zeitdiagramme

Die Zeitdiagramme zeichnen nur bei geänderten Daten, Maßeinstellungen oder tatsächlichen Größenänderungen neu. Der Größenbeobachter überwacht den äußeren Inhaltsbereich; SVGs sind unabhängig von dessen Größenberechnung positioniert. Fehlerhafte ältere Gruppeneinstellungen im Browserspeicher werden auf gültige Vorgaben zurückgeführt. Versionskennungen an den Oberflächendateien verhindern die Kombination alter Skripte mit neuerem HTML nach einem Neuladen.



## Automatische Auflösung und Linienfilter
Die Zeitauflösung ist automatisch; die bisherigen Intervall-Dropdowns sind entfernt. Zeitspannen bis drei Kalendermonate werden tageweise, bis zwei Kalenderjahre wochenweise und längere Spannen monatsweise dargestellt. Wochen beginnen montags. Angeschnittene Perioden zählen nur die ausgewählten Tage, nicht zusammenhängende Monate bleiben als Lücken erkennbar. Monthly patterns bleibt unverändert im Monatsraster.

Die Zeitdiagramme (`shared/comparison.js`, `shared/charts.js`) sind mit D3 gezeichnet. Beim Überfahren zeigt ein Fadenkreuz alle Werte der nächsten Periode.

Klicks auf eine Linie (bis 16 px Abstand) in By category setzen oder entfernen den zugehörigen Kategorienfilter. Klicks auf Group A/B übernehmen die nicht auf Any gesetzten Fahrzeug-, Licht-, Schwere- und Straßenkriterien dieser Gruppe; erneutes Klicken entfernt die so übereinstimmenden Kriterien. Vorhandene Zeit- und Bundeslandfilter bleiben erhalten.

Mit „All accidents“ zeigt Overview eine einzelne Gesamtreihe; hier wählt ein Klick ins Diagramm die nächste Zeitperiode. Mit einer Kategorieauswahl filtern Linien und Legenden die Kategorie. Die Unfallanzahl selbst ist kein Klickfilter. Direkte Linien- und Balkenwerte sind entfernt; Werte bleiben im Tooltip sichtbar.

### Recurring time patterns (Overview and Time & categories)

The **Overview time axis** selector switches both comparisons between **Timeline**, **Weekday** (Monday–Sunday), **Month of year** (January–December), and **Hour of day** (00:00–23:00). Recurring views sum all accidents in the current date range and shared selection into these bins; they show totals, not averages per day or month. Timeline detail adjusts automatically to the date range.

Recurring views use grouped bars (categories and cohorts can overlap, so stacking them would imply a false total). Click a recurring view’s bar or axis label to toggle a weekday, calendar-month or hour filter. Multiple values within one time dimension are combined with OR; different dimensions combine with AND. The filters appear as removable chips and affect all pages. Unselected bars retain their original heights and muted colours; the shared selection totals and other pages still use the chosen filter. The time-axis selector lives on Overview and also controls the two-group chart. Timeline lines and category/group legends continue to filter their own criteria. Reset clears the time filters as well.

Hour and weekday come from the `hour` and `weekday` columns of `data/accidents.bin` (original `USTUNDE` and `UWOCHENTAG`, weekday converted to Monday = 0) and are available immediately; there is no separate loading step any more.

Monthly patterns retains the month/year context counts and colour scale when a month, calendar month or year is selected. Other cells are dimmed with partial desaturation; their blue shading and tooltip counts stay visible. Orange outlines mark the intersection of active month, year and date selections.
