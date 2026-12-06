#!/usr/bin/env python3
"""Reusable embed updater for the Serie A Points Explorer.

Refreshes the current-season (2026-27) snapshot baked into the standalone
HTML files' <script id="embedded-data"> JSON, using the same Open Matchday
source the pages poll live. Historical seasons are left byte-for-byte
untouched; only the y=2026 season object and the top-level "retrieved" date
are rewritten.

Usage:
    python3 scripts/update-embed.py --fetch
        Download the latest results and update overview.html, analysis.html, data.html, early-season.html and boundaries.html.

    python3 scripts/update-embed.py path/to/results.csv
        Use a local results CSV you downloaded yourself.

Sources (mirror the page's urls):
    https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv
    https://cdn.jsdelivr.net/gh/oladeeayo/open-matchday@master/data/ITA_1_serie-a/results_2627.csv
"""

import csv
import datetime
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.request

CURRENT_YEAR = 2026  # the in-progress season held by the live Open Matchday feed
SOURCE_URLS = [
    "https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv",
    "https://cdn.jsdelivr.net/gh/oladeeayo/open-matchday@master/data/ITA_1_serie-a/results_2627.csv",
]
ROOT = Path(__file__).resolve().parents[1]
TARGET_FILES = [ROOT / "overview.html", ROOT / "analysis.html", ROOT / "data.html", ROOT / "early-season.html", ROOT / "boundaries.html"]

# Canonical club names, so the live feed's spellings (e.g. "Internazionale")
# match the historical data. Mirrors the CANON map in each page's script.
CANON = {
    "Internazionale": "Inter", "FC Internazionale Milano": "Inter",
    "AC Milan": "Milan", "AS Roma": "Roma", "Bologna FC": "Bologna",
    "Cagliari Calcio": "Cagliari", "Como Calcio": "Como", "ACF Fiorentina": "Fiorentina",
    "Frosinone Calcio": "Frosinone", "Genoa CFC": "Genoa", "Genova 1893 Circolo del Calcio": "Genoa",
    "Juventus FC": "Juventus", "Lazio Roma": "Lazio", "AS Livorno": "Livorno", "US Livorno": "Livorno",
    "A.C.R. Messina": "Messina", "FC Messina": "Messina", "AC Monza": "Monza", "SSC Napoli": "Napoli",
    "Parma AC": "Parma", "Parma FC": "Parma", "Pisa SC": "Pisa", "Sassuolo Calcio": "Sassuolo",
    "Torino FC": "Torino", "Udinese Calcio": "Udinese", "US Cremonese": "Cremonese", "US Lecce": "Lecce",
    "AC Venezia": "Venezia", "Lanerossi Vicenza": "Vicenza", "Vicenza Calcio": "Vicenza",
    "Salernitana Calcio 1919": "Salernitana", "Salernitana Sport": "Salernitana",
}


def canon(name):
    return CANON.get(name, name)

# --------------------------------------------------------------------------- #
# Fetching
# --------------------------------------------------------------------------- #
def fetch_csv_text():
    """Try each source URL; return raw CSV text or raise SystemExit."""
    last_err = None
    for url in SOURCE_URLS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "curl/8"})
            raw = urllib.request.urlopen(req, timeout=30).read()
            if not raw:
                raise RuntimeError("empty response")
            return raw.decode("utf-8-sig")
        except Exception as exc:  # SSL/network issues can occur on some hosts
            last_err = "%s: %s" % (url, exc)
    raise SystemExit(
        "Could not download updates from any source.\n  " + str(last_err) +
        "\n  Download the CSV yourself and pass its path as an argument."
    )


def local_csv_text(path):
    with open(path, "r", encoding="utf-8-sig") as fh:
        return fh.read()


def parse_rows(text):
    """Return list of row lists from CSV text (handles a leading BOM)."""
    try:
        return [row for row in csv.reader(io.StringIO(text.lstrip("\ufeff")), strict=True)
                if any(cell.strip() for cell in row)]
    except csv.Error as exc:
        raise SystemExit("Invalid CSV: %s" % exc) from exc


def build_current_season(rows, today):
    """Turn parsed CSV rows into the {"y", "teams", "matches"} season object."""
    if not rows:
        raise SystemExit("CSV is empty. Aborting.")
    header = [c.strip().lower() for c in rows[0]]
    if len(set(header)) != len(header):
        raise SystemExit("Duplicate CSV column names. Aborting.")
    idx = {col: i for i, col in enumerate(header)}
    for col in ("date", "home", "away", "ft_home", "ft_away"):
        if col not in idx:
            raise SystemExit(
                "CSV is missing the '%s' column (header: %s). Expected the Open "
                "Matchday format (date,home,away,ft_home,ft_away)." % (col, header)
            )

    names, matches, seen = set(), [], set()
    for raw in rows[1:]:
        if len(raw) != len(header):
            raise SystemExit("Incomplete CSV row. Aborting.")
        date = raw[idx["date"]].strip()
        home = canon(raw[idx["home"]].strip())
        away = canon(raw[idx["away"]].strip())
        hg = raw[idx["ft_home"]].strip()
        ag = raw[idx["ft_away"]].strip()

        try:
            parsed_date = datetime.date.fromisoformat(date)
        except ValueError as exc:
            raise SystemExit("Invalid calendar date %r. Aborting." % date) from exc
        if parsed_date.isoformat() != date:
            raise SystemExit("Expected an ISO date, got %r. Aborting." % date)
        if date < "%d-07-01" % CURRENT_YEAR or date > "%d-06-30" % (CURRENT_YEAR + 1):
            raise SystemExit("Out-of-range date %r in the feed. Aborting." % date)
        if not hg and not ag:
            continue  # not a completed result
        if not (re.fullmatch(r"[0-9]+", hg) and re.fullmatch(r"[0-9]+", ag)):
            raise SystemExit("Invalid full-time goals. Aborting.")
        if date > today:
            raise SystemExit("Future completed result %r. Aborting." % date)
        if not home or not away or home == away:
            raise SystemExit("Bad teams in a row: %r vs %r" % (home, away))
        if (home, away) in seen:
            raise SystemExit("Duplicate fixture: %s vs %s. Aborting." % (home, away))
        seen.add((home, away))

        names.add(home)
        names.add(away)
        matches.append([date, home, away, int(hg), int(ag)])

    if len(names) != 20:
        raise SystemExit("Expected exactly 20 teams, found %d. Aborting." % len(names))

    teams = sorted(names)
    matches.sort(key=lambda m: m[0])
    return {
        "y": CURRENT_YEAR,
        "teams": teams,
        "matches": [[m[0], teams.index(m[1]), teams.index(m[2]), m[3], m[4]] for m in matches],
        "source": "open-matchday",
    }


# --------------------------------------------------------------------------- #
# Surgical HTML/JSON rewrite
# --------------------------------------------------------------------------- #
def prepare_update(path, current, today):
    """Validate one page and return its new content without writing anything."""
    with open(path, "r", encoding="utf-8") as fh:
        h = fh.read()

    mm = re.search(r'(<script id="embedded-data" type="application/json">)([\s\S]*?)(</script>)', h)
    if not mm:
        raise SystemExit("Could not locate the embedded-data block in %s. Aborting." % path)

    before = json.loads(mm.group(2))

    # Pre-check invariants before we touch anything.
    seasons = before["seasons"]
    if not any(s.get("y") == CURRENT_YEAR for s in seasons):
        raise SystemExit("No %d season present in %s. Aborting." % (CURRENT_YEAR, path))
    previous = next(s for s in seasons if s.get("y") == CURRENT_YEAR)
    if set(previous["teams"]) != set(current["teams"]):
        raise SystemExit("Unexpected club roster in %s. Aborting." % path)

    def fixtures(season):
        return {(season["teams"][m[1]], season["teams"][m[2]]) for m in season["matches"]}

    if len(current["matches"]) < len(previous["matches"]) or not fixtures(previous) <= fixtures(current):
        raise SystemExit("Older or incomplete snapshot for %s. Aborting." % path)
    for s in seasons:
        if len(set(s["teams"])) != len(s["teams"]):
            raise SystemExit("Duplicate team names in season %d; refusing to touch %s." % (s["y"], path))

    raw = mm.group(2)
    # 1) update the top-level "retrieved" date
    raw_new = re.sub(r'"retrieved":\s*"[^"]*"', '"retrieved":"%s"' % today, raw, count=1)
    # 2) replace only the current-season object. Whitespace-tolerant regex so it
    #    works whether the JSON was written compact or with spaces after colons.
    pat = re.compile(r'\{"y":\s*%d.*?"source":\s*"open-matchday"\}' % CURRENT_YEAR, re.S)
    mt = pat.search(raw_new)
    if not mt:
        raise SystemExit("Could not locate the current-season (y=%d) object in %s. Aborting." % (CURRENT_YEAR, path))
    new_seg = json.dumps(current, ensure_ascii=False, separators=(",", ":"))
    raw_new = raw_new[:mt.start()] + new_seg + raw_new[mt.end():]

    # Validate the rewritten JSON and that historical data is untouched.
    after = json.loads(raw_new)

    def keyed(seasons_list):
        return json.dumps([s for s in seasons_list if s.get("y") != CURRENT_YEAR], sort_keys=True)

    if keyed(after["seasons"]) != keyed(before["seasons"]):
        raise SystemExit("Historical seasons were altered during the rewrite of %s; "
                         "aborting without writing." % path)
    for extra_key in ("excluded", "sources"):
        if json.dumps(before.get(extra_key), sort_keys=True) != json.dumps(after.get(extra_key), sort_keys=True):
            raise SystemExit("The '%s' field changed unexpectedly in %s; aborting." % (extra_key, path))

    new_cur = [s for s in after["seasons"] if s.get("y") == CURRENT_YEAR][0]
    if len(new_cur["teams"]) != len(current["teams"]) or len(new_cur["matches"]) != len(current["matches"]):
        raise SystemExit("Post-write sanity check failed for %s; aborting." % path)
    if len(set(new_cur["teams"])) != len(new_cur["teams"]):
        raise SystemExit("Duplicate team names after rewrite in %s; aborting." % path)

    return h[:mm.start(2)] + raw_new + h[mm.end(2):]


def update_files(paths, current, today):
    """Validate every page, stage all outputs, then replace; roll back on failure.

    Each rename is atomic. Multiple files cannot be atomically renamed together;
    recoverable write errors restore originals, but a process/power loss between
    renames may still require rerunning the updater.
    """
    paths = [Path(path) for path in paths]
    originals = {path: path.read_bytes() for path in paths}
    updates = {path: prepare_update(path, current, today).encode("utf-8") for path in paths}
    staged, replaced = {}, []
    try:
        for path, content in updates.items():
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
                staged[path] = Path(output.name)
                output.write(content)
            os.chmod(staged[path], path.stat().st_mode)
        for path in paths:
            # Do not overwrite edits made while preparing the update.
            if path.read_bytes() != originals[path]:
                raise RuntimeError("File changed during update: %s" % path)
            os.replace(staged[path], path)
            replaced.append(path)
    except BaseException:
        for path in reversed(replaced):
            path.write_bytes(originals[path])
        raise
    finally:
        for temporary in staged.values():
            temporary.unlink(missing_ok=True)


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def main(argv):
    if len(argv) == 2 and argv[1] in ("-h", "--help"):
        print(__doc__)
        return 0
    if len(argv) == 2 and argv[1] == "--fetch":
        csv_text = fetch_csv_text()
    elif len(argv) == 2 and argv[1].lower().endswith(".csv"):
        csv_text = local_csv_text(argv[1])
    else:
        print(__doc__)
        return 2

    today = datetime.date.today().isoformat()
    rows = parse_rows(csv_text)
    current = build_current_season(rows, today)

    print("Built current season: %d teams, %d matches%s."
          % (len(current["teams"]), len(current["matches"]),
             " (through %s)" % current["matches"][-1][0] if current["matches"] else ""))
    update_files(TARGET_FILES, current, today)
    for path in TARGET_FILES:
        print("  %-14s -> %d matches, %d teams (retrieved %s)" %
              (path.name, len(current["matches"]), len(current["teams"]), today))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

