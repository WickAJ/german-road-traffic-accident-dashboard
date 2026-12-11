"""Serve the current dashboard with Python's standard library only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
import argparse
import webbrowser


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Ask the browser to re-check every file on each load (unchanged files are answered with 304,
    so this costs almost nothing). Otherwise browsers may reuse an outdated page module or style
    sheet after a git pull, e.g. a new template with an old pages/*/…js."""

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description='Aktuelles Unfall-Dashboard lokal starten')
    parser.add_argument('--port', type=int, default=5010)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    folder = Path(__file__).resolve().parent
    required = ['index.html', 'styles.css', 'app.js', 'calendar.js', 'geography.js']
    required.extend(['shared/charts.js', 'shared/comparison.js', 'shared/pages.js', 'shared/data.js'])
    required.extend(['data/accidents.json', 'data/accidents.bin', 'data/coords.bin', 'data/regions.json'])
    missing = [name for name in required if not (folder / name).is_file()]
    if missing:
        parser.exit(1, 'Dateien fehlen. Bitte den gesamten Ordner dashboard-neu kopieren:\n' + '\n'.join(missing) + '\n')
    handler = partial(NoCacheHandler, directory=str(folder))
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    except OSError as error:
        parser.exit(1, f'Server konnte nicht starten: {error}\nIst das Dashboard schon offen? Sonst mit --port 5011 starten.\n')
    url = f'http://127.0.0.1:{args.port}/#overview'
    print(f'AKTUELLES DASHBOARD\n{url}\nZum Beenden: Ctrl+C / Strg+C', flush=True)
    opener = None
    if not args.no_browser:
        opener = Timer(0.5, webbrowser.open, args=(url,))
        opener.daemon = True
        opener.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nDashboard beendet.')
    finally:
        if opener:
            opener.cancel()
        server.server_close()


if __name__ == '__main__':
    main()
