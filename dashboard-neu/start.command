#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
    python3 start.py
else
    echo "Python 3 fehlt. Bitte zuerst Python 3 installieren."
fi
printf '\nZum Schliessen Enter druecken. '
read -r answer
