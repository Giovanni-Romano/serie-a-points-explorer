# Serie A • Historical Points Explorer

How unusual is this table? Compare Serie A points `P` at position `n` after each club's first `M` completed matches, across all seasons using 3 points for a win.

## Live site

This repository is configured as a GitHub Pages site. Push the default branch to your repo, then enable Pages (Settings → Pages → deploy from branch → `main` / root).

## What's inside

- `index.html` — main overview page: plots points at every league position (1st → last) after M matches, one dot per historical season, with the chosen season highlighted in red. Controls: matches, target season, era and league-size filters.
- `analysis.html` — the interactive single-position tool: compare points P at position n after M matches and open the season-by-season evidence table. Links back to the main page.
- Each page is a single self-contained HTML file (CSS + embedded dataset + app logic). No build step needed; host them as-is on static hosting.
- Embedded dataset: 2025–26 and earlier seasons plus a current-season snapshot (contained in each page).
- `scripts/update-embed.py` — refreshes the embedded current-season snapshot (see "Refreshing the embedded snapshot" below).

## Data provenance

Historical seasons (to 2025–26): [engsoccerdata](https://github.com/jalapic/engsoccerdata) (James P. Curley; non-commercial), with 2025–26 from [Openfootball](https://github.com/openfootball/italy). Current season (2026–27): [Open Matchday contributors](https://github.com/oladeeayo/open-matchday), fetched on load and hourly, with a CDN fallback; third-party results, not an official feed.

## Refreshing the embedded snapshot

Each page ships with a current-season snapshot baked into its `<script id="embedded-data">`. To bring it up to date (e.g. after a round's results are in), use the helper script:

```bash
# 1) auto-download the latest results and update both HTML files:
python3 scripts/update-embed.py --fetch

# 2) or, if you prefer to control the download yourself:
curl -sSL -o results.csv https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv
python3 scripts/update-embed.py results.csv
```

What it does:
- Reads the Open Matchday CSV (`date,home,away,ft_home,ft_away`) — the same format the pages fetch live.
- Canonicalises team names (so `Internazionale` becomes `Inter`, etc.) so the live spellings match the historical data.
- Keeps only completed results up to today, requires exactly 20 clubs, and writes the `[date, homeIdx, awayIdx, homeGoals, awayGoals]` match list.
- Rewrites **only** the current-season (`y` = 2026) object and the top-level `retrieved` date in `index.html` and `analysis.html`. Historical seasons, the `excluded` list and the `sources` list are left byte-for-byte untouched (the script verifies this and refuses to write otherwise).
- Aborts without writing if the CSV looks wrong (missing columns, fewer than 20 clubs, out-of-range dates, duplicate teams, altered history).

Notes:
- The pages self-update hourly while open as a convenience, but the *default* value shown for **Matches (M)** is computed from the embedded snapshot at page load. Run this script (or the page's refresh) and push to make new results the default for visitors.
- Requires Python 3. Run `python3 scripts/update-embed.py --help` for the usage text.
- After running it, commit the two HTML files and push to update the live site.


## Editing guide

See the comments at the top of `index.html`:
1. Appearance — edit the CSS block.
2. Visible descriptions and labels — edit the HTML below.
3. Embedded dataset — leave unchanged when editing descriptions.
4. App logic — generated wording lives in `textContent` assignments.

Keep element IDs unchanged. The file remains a single standalone HTML page suitable for static hosting.
