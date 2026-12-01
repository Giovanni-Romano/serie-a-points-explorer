# Serie A • Historical Points Explorer

How unusual is this table? Compare Serie A points `P` at position `n` after each club's first `M` completed matches, across all seasons using 3 points for a win.

## Live site

This repository is configured as a GitHub Pages site. Push the default branch to your repo, then enable Pages (Settings → Pages → deploy from branch → `main` / root).

## What's inside

- `index.html` — main overview page: plots points at every league position (1st → last) after M matches, one dot per historical season, with the chosen season highlighted in red. Controls: matches, target season, era and league-size filters.
- `analysis.html` — the interactive single-position tool: compare points P at position n after M matches and open the season-by-season evidence table. Links back to the main page.
- Each published page is a single self-contained HTML file (CSS + embedded dataset + app logic). Host them as-is on static hosting.
- `src/common.js` — shared raw table reconstruction, CSV validation, tooltips and refresh handling.
- `src/schedule.js` — regularized Bradley–Terry–Davidson model and balanced-schedule expected-points corrections for the analysis page.
- `src/prior-calibration.js` — generated historical candidate scores for rolling selection of preseason prior settings.
- `src/overview.js` and `src/analysis.js` — page-specific calculations and rendering.
- `scripts/build-pages.py` — embeds these readable sources into the standalone pages after JavaScript edits. It leaves page content and embedded data unchanged.
- `tests/` — dependency-free Node and Python regression checks.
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
- Keeps completed results up to today, requires exactly 20 clubs, and writes the `[date, homeIdx, awayIdx, homeGoals, awayGoals]` match list. Validates calendar dates, scores and canonical fixture uniqueness; future fixtures without scores are skipped.
- Rewrites **only** the current-season (`y` = 2026) object and the top-level `retrieved` date in `index.html` and `analysis.html`. Historical seasons, the `excluded` list and the `sources` list are left byte-for-byte untouched (the script verifies this and refuses to write otherwise).
- Validates both pages before writing either. Rejects incomplete or older snapshots, unexpected club rosters, missing columns, invalid dates, duplicate fixtures and altered history. Stages both outputs and restores originals on recoverable replacement errors. A process or power interruption between file replacements may require rerunning the updater.

Notes:
- The pages self-update hourly while open. **Matches (M)** defaults to the minimum games played by any club in the embedded current-season snapshot. A successful refresh updates that default while the current season is selected, unless the visitor has edited M. Selected seasons and manual test points are preserved. Run the updater and push to refresh the embedded fallback for visitors.
- Requires Python 3. Run `python3 scripts/update-embed.py --help` for the usage text.
- After running it, commit the two HTML files and push to update the live site.


## Editing guide

See the comments at the top of `index.html`:
1. Appearance — edit the CSS block.
2. Visible descriptions and labels — edit the HTML below.
3. Embedded dataset — leave unchanged when editing descriptions.
4. App logic — edit `src/common.js`, `src/overview.js`, `src/analysis.js`, or `src/schedule.js`, then run `python3 scripts/build-pages.py`. If the schedule model, canonical club-name map or historical results change, first run `node scripts/calibrate-priors.cjs` to refresh cached calibration scores. Generated wording lives in the rendering functions. Do not edit the generated inline JavaScript directly.

Keep element IDs unchanged. The file remains a single standalone HTML page suitable for static hosting.


## Validation

No third-party packages are required. Use a recent Node.js release (Node 18 or later) and Python 3.10 or later:

```bash
python3 scripts/build-pages.py --check
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

The JavaScript checks run the actual inline page scripts with a small simulated DOM and mocked feeds. They cover snapshot validation, control preservation, missing positions, hypothetical points and evidence headers. Recorded baseline hashes preserve raw tables and comparisons; schedule-model tests check derivatives, balanced schedules, early-season stability and information cutoffs. Browser layout and live feed availability require separate checks.

## Schedule adjustment

Both adjusted modes use a regularized Bradley–Terry–Davidson model with wins, draws and home advantage. Each club’s raw points are corrected by the difference between model-expected points against a balanced opponent/venue mix and its actual first-M fixtures. **Using latest results** fits all available season results and reassesses earlier matches; **Using results before each match** refits before each date using strictly earlier dates. Before each season, prior settings are selected using predictions from the latest ten completed earlier seasons, with a conservative fallback when fewer than three usable seasons are available. The settings stay fixed during that season. Both methods start from earlier completed seasons when available, with extra uncertainty for season-to-season changes and broader starting beliefs for clubs absent from the previous roster. Missing history falls back to equal starting ratings. Corrections are measured in points and do not depend on the comparison cohort. These are model-based descriptive estimates, not causal effects or confidence levels.

See [the statistical review, literature comparison and method specification](docs/schedule-adjustment.md). Run `node scripts/validate-schedule.cjs` for a reproducible pre-match predictive diagnostic and shrinkage sensitivity checks. Run `node scripts/validate-priors.cjs` to reproduce rolling-prior selection and early-season comparisons with neutral and fixed-setting priors.
