# Serie A Observatory

A bilingual, theme-aware static website for historical Serie A analysis. Compare reconstructed points after each club's first M completed matches, with optional schedule adjustment.

## Pages and navigation

- `index.html` — home page and entry point to the sections.
- `overview.html` — **Historical points → League overview**: all positions, historical distributions, optional schedule adjustment, a position-by-position comparison table and CSV export. This contains the analysis previously at `index.html`.
- `analysis.html` — **Historical points → Position comparison**: one raw-table position, historical evidence, an optional points benchmark and CSV export. Its original URL is preserved.
- `early-season.html` — **Historical points → Early-season signals**: pooled Pearson correlations for raw/pre-match-adjusted points and pooled Spearman correlations for standings, with final-season and remaining-match outcomes and optional individual-season curves.
- `boundaries.html` — **Historical points → Historical boundaries**: a team's cumulative points against the empirical historical lower/upper point boundaries for a season objective (championship, top-4/5/6, custom final position or avoiding relegation), with rolling reference windows, CSV export and a latest-match summary. Based on Ted Knutson's post crediting @HVanBrewer; see `methodology.html#boundaries`.
- `methodology.html` — **Methods**: reconstructed tables, schedule adjustment, the probability model, historical priors, validation and limitations. Results pages link here rather than repeating these descriptions.
- `data.html` — **Data & sources**: archive coverage, current snapshot, source credits and excluded seasons.

Each plot has a three-way schedule-adjustment control; switching modes preserves comparison filters and the overview’s highlighted season. The overview supports highlighting a historical season by clicking a point or choosing a season, with a clear button beside the dropdown.

The header provides section/subsection navigation, English/Italian buttons, and a light/dark toggle. Preferences are stored locally and persist across pages. With no saved choice, the site uses the browser language (Italian or English) and system colour scheme. The layout supports small screens, keyboard navigation, accessible chart tooltips and horizontal scrolling of wide charts/tables.

All generated pages are standalone HTML files. No runtime framework, package installation or server is required for hosting. Existing Umami analytics are retained. For GitHub Pages, deploy `main` / root; do not omit `overview.html`, `methodology.html` or `data.html`.

## Source structure and editing

- `src/templates/base.html` — shared header, dropdown navigation, preferences, footer and document shell.
- `src/templates/controls.html` — shared comparison settings.
- `src/templates/schedule-controls.html` — shared three-way adjustment buttons beside each plot.
- `src/pages/*.html` — page-specific content; long prose has separate English and Italian blocks.
- `src/site.css` — shared design system, light/dark colours and responsive layout.
- `src/site.js` — interface translations, number/date formatting, navigation and preference persistence.
- `src/common.js` — raw table reconstruction, CSV validation, refresh handling, tooltips and CSV downloads.
- `src/schedule.js` — the shared schedule model used by **both** analyses.
- `src/prior-calibration.js` — generated historical candidate scores for rolling selection of prior settings.
- `src/early-season-math.js` — pooled correlation, tied-rank and historical-input calculations.
- `src/early-season-data.js` — generated historical pre-match inputs, fingerprinted against the model, priors, canonical names, calculation source and completed archive.
- `scripts/build-early-season.cjs` — rebuilds those inputs offline so visitors do not replay all model fits.
- `src/overview.js`, `src/analysis.js`, `src/data.js`, `src/early-season.js` — page-specific presentation and interactions.
- `scripts/build-pages.py` — builds all pages from the shared sources, preserving the embedded dataset exactly.

Edit the source files, then regenerate:

```bash
python3 scripts/build-pages.py
```

Do not edit generated HTML directly. `analysis.html` supplies the authoritative embedded dataset to the builder. Keep element IDs stable: scripts use them to connect controls and results. Formatting and translation changes do not alter model calculations.

To add a page, create `src/pages/<name>.html`, register its title, section, data requirement and JavaScript sources in `PAGES` in `scripts/build-pages.py`, and add its section/subsection link in `src/templates/base.html`. Existing analysis pages can be grouped under additional sections without duplicating the shared layout.

To add an interface phrase, use `data-i18n="English phrase"` in a template or `t('English phrase')` in JavaScript and add its Italian translation to `ITALIAN` in `src/site.js`. Use `number()` and `displayDate()` for displayed values. CSV schemas and numeric values remain locale-independent for reproducibility.

If the schedule model, canonical club-name map or historical data changes, rebuild calibration scores **before** building pages:

```bash
node scripts/calibrate-priors.cjs
node scripts/build-early-season.cjs
python3 scripts/build-pages.py
```

The builder rejects stale calibration inputs using SHA-256 fingerprints. Live snapshot updates within the existing season do not alter historical calibration inputs.

## Refreshing the embedded snapshot

Both analyses and the data page contain the same current-season snapshot. The early-season page embeds only that current-season record for its live progress marker; its historical correlation inputs remain separate. They check for updates on load and hourly while open, with a CDN fallback. Failed or incomplete feeds retain the last valid snapshot. Matches played defaults to the minimum club game count; refreshing preserves visitor-selected seasons, manual match counts and benchmark points.

To refresh the saved snapshot:

```bash
python3 scripts/update-embed.py --fetch
# Or use an already downloaded Open Matchday CSV:
python3 scripts/update-embed.py results.csv
python3 scripts/build-pages.py --check
```

The updater validates dates, scores, canonical team identities, fixture uniqueness, roster consistency and snapshot completeness before writing. It updates **overview.html, analysis.html, data.html, early-season.html and boundaries.html**, preserving historical seasons, source metadata, exclusions and other page content. All files validate before any replacement; recoverable replacement errors restore the originals. A power/process interruption between file replacements may require rerunning the updater. Commit all five updated pages together.

## Data provenance

Historical results: [engsoccerdata](https://github.com/jalapic/engsoccerdata), James P. Curley (source credit: non-commercial use). The 2025–26 season comes from [Openfootball](https://github.com/openfootball/italy), credited as public-domain data in the archive. The current 2026–27 feed is from [Open Matchday contributors](https://github.com/oladeeayo/open-matchday); third-party results, not an official league feed.

Raw points use `3W + D` in every era. Deductions, title awards and official head-to-head tie-breaks are not reconstructed. Excluded seasons and reasons appear on the data page.

## Schedule adjustment

Both views retain positions from the raw reconstructed table. They use the same regularized Bradley–Terry–Davidson model for wins, draws and home advantage. Corrections compare expected points on a balanced opponent/venue mix against the club's actual first-M fixtures.

**With hindsight** reassesses earlier fixtures using all available season results. **Before each match** fits strictly earlier dates with fixed starting priors informed by previous seasons when available. Historical priors and rolling settings use completed earlier seasons only. Corrections are estimates in points, not causal effects or confidence levels. The overview's outlined blue markers and the comparison chart's dashed blue line preserve the selected clubs' unadjusted points.

The early-season subsection includes only completed 20-club seasons from 2004–05 onward, using the same cohort at each match count. It pools club-season observations rather than averaging per-season coefficients. Remaining-match curves stop at match 37; undefined correlations stay missing. Both predictors share the same raw outcome, and schedule adjustments use only earlier-date information. Individual-season curves show heterogeneity; no confidence bands or significance tests are estimated. Each chart can fit its y-axis to visible curves, and a dashed marker follows the live season’s minimum club match count. CSV exports include pooled and individual coefficients.

After changing `src/early-season-math.js`, rebuild with `node scripts/build-early-season.cjs` before running the page builder. Live-season snapshot updates do not change these completed-season inputs.

The public explanation is `methodology.html`. The detailed technical specification and literature review remain in [docs/schedule-adjustment.md](docs/schedule-adjustment.md).

## Validation

Use Node.js 18+ and Python 3.10+; no third-party test packages are required:

```bash
python3 scripts/build-pages.py --check
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

Tests cover model derivatives, temporal cutoffs, priors, rolling calibration, snapshot validation/rollback, raw-method preservation, cross-view schedule-adjustment parity, CSVs, language/theme persistence, translation coverage, navigation links, unique IDs and shared datasets. The Node tests use a small simulated DOM; responsive layout, dropdown interaction and actual browser behaviour need browser checks too.

For reproducible forecasting diagnostics:

```bash
node scripts/validate-schedule.cjs
node scripts/validate-priors.cjs
```

These are historical benchmarks examined during model development, not pristine untouched test sets.

To reproduce the descriptive adjustment investigation, run `node scripts/diagnose-early-adjustment.cjs`. See [the investigation](docs/early-season-adjustment-investigation.md) and its fingerprinted JSON diagnostics. This does not retune the model.


## Historical archive rebuilding

The historical archive (94 completed seasons, 1929-30 through 2025-26, including
eight recovered championships) is rebuilt with a separate, deterministic
pipeline. It never touches the automatic current-season updater
(`scripts/update-embed.py`); rebuilding history and refreshing the snapshot are
independent operations. The pinned raw CSV
(`data/raw/italy-<pinned sha256>.csv`) stays out of version control.

Run in this exact order from the repository root:

```bash
# 1. Pin and checksum-verify the raw engsoccerdata input
node scripts/fetch-raw-history.cjs

# 2. Reconstruct the pre-correction baseline from the raw CSV
#    (build-history.cjs IS the baseline builder; flags: --corrected rebuilds
#    the corrected archive, --verify re-runs the verification battery)
node scripts/build-history.cjs

# 3. Generate the corrections manifest (data/history-corrections.json)
node scripts/build-corrections.cjs

# 4. Validate the corrections manifest against the raw and baseline archives
node scripts/check-corrections.cjs

# 5. Rebuild the corrected historical archive (deterministic; sha256-logged)
node scripts/build-history.cjs --corrected

# 6. Independent validation of every recovered season against RSSSF round records
python3 scripts/validate-recovered-seasons.py

# 7. Integrate the corrected archive into the five embedded page datasets
node scripts/integrate-history.cjs            # add --check for a dry run

# 8. Recalibrate the schedule priors over the integrated archive
node scripts/calibrate-priors.cjs

# 9. Regenerate the early-season artifacts
node scripts/build-early-season.cjs

# 10. Rebuild all pages from their sources (no hand edits)
python3 scripts/build-pages.py

# 11. Full automated validation
python3 scripts/build-pages.py --check
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

The corrections manifest and the historical audit reports are in
`data/history-corrections.json` and `docs/historical-data-audit-*.json`.
See also [the historical audit plan](PLAN-historical-data-audit.md).
