#!/usr/bin/env python3
"""Reusable embed updater for the Serie A Points Explorer.

Refreshes the current-season (2026-27) snapshot baked into the standalone
HTML files' <script id="embedded-data"> JSON, using the same Open Matchday
source the pages poll live. Historical seasons are left byte-for-byte
untouched; only the y=2026 season object and the top-level "retrieved" date
are rewritten.

Usage:
    python3 scripts/update-embed.py --fetch
        Download the latest results and update both index.html and analysis.html.

    python3 scripts/update-embed.py path/to/results.csv
        Use a local results CSV you downloaded yourself.

Sources (mirror the page's urls):
    https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv
    https://cdn.jsdelivr.net/gh/oladeeayo/open-matchday@master/data/ITA_1_serie-a/results_2627.csv
"""

import datetime
import json
import re
import sys
import urllib.request

CURRENT_YEAR = 2026  # the in-progress season held by the live Open Matchday feed
SOURCE_URLS = [
    "https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv",
    "https://cdn.jsdelivr.net/gh/oladeeayo/open-matchday@master/data/ITA_1_serie-a/results_2627.csv",
]
TARGET_FILES = ["index.html", "analysis.html"]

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
    text = text.lstrip("\ufeff")
    return [line.split(",") for line in text.splitlines() if line.strip()]


def build_current_season(rows, today):
    """Turn parsed CSV rows into the {"y", "teams", "matches"} season object."""
    header = [c.strip().lower() for c in rows[0]]
    idx = {col: i for i, col in enumerate(header)}
    for col in ("date", "home", "away", "ft_home", "ft_away"):
        if col not in idx:
            raise SystemExit(
                "CSV is missing the '%s' column (header: %s). Expected the Open "
                "Matchday format (date,home,away,ft_home,ft_away)." % (col, header)
            )

    names, matches = set(), []
    for raw in rows[1:]:
        if len(raw) <= max(idx.values()):
            continue
        date = raw[idx["date"]].strip()
        home = canon(raw[idx["home"]].strip())
        away = canon(raw[idx["away"]].strip())
        hg = raw[idx["ft_home"]].strip()
        ag = raw[idx["ft_away"]].strip()

        if date < "%d-07-01" % CURRENT_YEAR or date > "%d-06-30" % (CURRENT_YEAR + 1):
            raise SystemExit("Out-of-range date %r in the feed. Aborting." % date)
        if date > today:
            continue  # scheduled, not yet played
        if not (hg.isdigit() and ag.isdigit()):
            continue  # not a completed result
        if not home or not away or home == away:
            raise SystemExit("Bad teams in a row: %r vs %r" % (home, away))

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
def update_file(path, current, today):
    with open(path, "r") as fh:
        h = fh.read()

    mm = re.search(r'(<script id="embedded-data" type="application/json">)([\s\S]*?)(</script>)', h)
    if not mm:
        raise SystemExit("Could not locate the embedded-data block in %s. Aborting." % path)

    before = json.loads(mm.group(2))

    # Pre-check invariants before we touch anything.
    seasons = before["seasons"]
    if not any(s.get("y") == CURRENT_YEAR for s in seasons):
        raise SystemExit("No %d season present in %s. Aborting." % (CURRENT_YEAR, path))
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

    with open(path, "w") as fh:
        fh.write(h[:mm.start(2)] + raw_new + h[mm.end(2):])
    return len(current["matches"]), current["teams"]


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
    for path in TARGET_FILES:
        n, teams = update_file(path, current, today)
        print("  %-14s -> %d matches, %d teams (retrieved %s)" % (path, n, len(teams), today))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

