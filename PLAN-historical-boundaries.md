# Plan — Historical boundaries / Soglie storiche (approved)

Approved planning report of 2026-12-06, revised by the user's methodological decisions.
Workflow: implement one milestone per Act session, validate, update this file, stop.

## Approved methodology

### Eligible seasons
- 20 teams, balanced double round-robin, 38 scheduled regular-season matches per team, original 3-1-0 scoring (Serie A from 1994–95). In the current archive this selects exactly 2004–05 onward (the 20-team 1948–1952 seasons are 2-point era and are excluded).
- Applied identically to selectable focus seasons and to the historical reference sample.
- Reference seasons: eligible, completed, strictly preceding the focus season (`y < focus.y`). The focus season never contributes to its own boundaries (no look-ahead).
- Current incomplete season: eligible as focus season, never as reference season.
- Earliest eligible focus season (2004–05) yields an empty reference sample — supported, informative empty state.
- No normalization of other league formats (explicitly out of scope). Missing-season recovery is a separate future task; the existing dataset is not modified.

### Objectives (final positions in reconstructed on-field standings only)
| Objective | Success condition |
|---|---|
| Championship | Final rank = 1 |
| Champions League (Top 4) | Final rank ≤ 4 |
| Europa League (Top 5) | Final rank ≤ 5 |
| Conference League (Top 6) | Final rank ≤ 6 |
| Avoid relegation | Final rank ≤ 17 (failure = bottom three) |
| Custom top-k | Final rank ≤ k, UI range 1…N−1 (k = N supported by the engine for validation) |

- No curated relegation table; no scandal-season exclusions. 2005–06 / 2006–07 enter the sample with on-field reconstructed outcomes (3W + D, no sanctions).
- Ranking reuses the Observatory convention (points → GD → GF → name, as `buildTable` in `src/common.js`); a parity test covers engine `finalStandings` vs `buildTable`.
- Required documentation distinctions: reconstructed championship ≠ officially awarded Scudetto; "avoid relegation" ≠ actual Serie A survival; sanctions, title awards and relegation playoffs not incorporated; European objectives are simplified position targets, not historical qualification outcomes (Coppa Italia effects, changing UEFA rules and places, UEFA-performance places, competitions not existing throughout the period; top-5/6 = at least that position target).

### Boundaries
- `L(m) = min{P(i,s,m) : A = 1} − 1`, `U(m) = max{P(i,s,m) : A = 0} + 1` over eligible historical team-seasons with at least m matches played. Matches-actually-played (date order) is the horizontal coordinate.
- Ties at an extreme are preserved: all determining team-seasons are returned, even if the UI shows a subset.
- Undefined boundaries (empty success / failure group) are `null`, never 0; gaps are never bridged.
- Boundary states per m: defined; undefined (empty group); defined but outside the attainable range (L = −1, or U > 3m); empty reference sample (top level).
- Gap/overlap case: if L(m) ≥ U(m), points totals satisfying both conditions are classified as "historical gap" (never historically achieved, never historically failed) — never contradictory interpretations, never arbitrary priority.
- Classification regions: below-lower (never historically achieved), above-upper (no historical failure), between, gap; equality with a boundary belongs to that boundary's region.
- Points are match-earned 3W + D in every season (site-wide convention; official standings points are not used).

### Initial page state (Milestone 2)
- Default focus season: current. No default team, objective or custom k; placeholders ("Select a team" / "Select an objective" / "Select a position") and an informative empty state until all required inputs are chosen; custom k awaited explicitly. Team preserved across focus-season changes only if present in the new roster. Team list restricted to the focus season's clubs.

### Controls (Milestone 2)
- Season in focus (eligible seasons only), team in focus, season objective, custom top-k (1…N−1), historical period (adapted to the eligible period; "All available seasons" = all eligible completed seasons preceding the focus season; proposed cutoffs: all / since 2009–10 / since 2014–15), show/hide lower and upper boundaries. League-format selector removed on this page only (other pages untouched).

### Attribution
- Inspiration: Ted Knutson's post (https://x.com/mixedknuts/status/2128397289257353319), crediting @HVanBrewer for the original analysis. Included in page descriptions and the methodology section.

## Files

### Milestone 1 — Statistical engine + tests (this session)
- Create `src/boundaries-math.js` — pure, DOM-free engine: eligibility, trajectories (matches-actually-played), final standings (Observatory ranking convention), objective thresholds, reference-sample construction (focus/era/eligibility/completeness), boundaries with tie preservation and unattainable flags, classification incl. gap case, focus-team trajectory.
- Create `tests/boundaries.test.cjs` — synthetic tests (spec example, ties, equality, empty groups, L = −1, U > 3m, gap/overlap, objective equivalences incl. k = 1/4/5/6/17 and k = N, determinant variation per m, eligibility/era/focus-exclusion/incomplete-season/look-ahead filtering, empty sample) and real-data verification with an independent direct recomputation against the embedded archive (focus 2026 and a mid-period focus), plus `finalStandings` ↔ `buildTable` parity over all eligible completed seasons and a performance timing check.

### Milestone 2 — Interactive visualization + website integration (completed 2026-12-06, approved)
- Create `src/pages/boundaries.html`, `src/boundaries.js`.
- Modify `scripts/build-pages.py` (page registration + subnav string), `src/templates/base.html` (nav link), `scripts/update-embed.py` (TARGET_FILES), `src/site.css` (page-scoped styles: boundary colors, shading, control widths), `src/site.js` (translations).
- Validation: build + `--check`, plotted-vs-engine consistency tests, full existing regression, headless Chrome smoke EN/IT, no JS errors.

### Milestone 3 — EN/IT descriptions, styling, responsive layout (completed 2026-12-06)
- Modify `src/site.js` (translation coverage), `src/site.css` (responsive rules), `src/pages/methodology.html` (`#boundaries` section EN + IT), `README.md`.
- Validation: translation-coverage test incl. new page; headless Chrome measurements 1440/1280/1100/1099/760 px EN+IT; prose reviewed for statistical correctness (no certainty claims).

### Milestone 4 — Comprehensive validation and regression (completed 2026-12-06)
- Full suites; headless Chrome functional matrix (EN/IT × seasons × teams × objectives incl. custom k × filters × toggles × empty/undefined/gap states × layouts); update-embed compatibility; performance report; explicit list of checks not performable.

### Deferred optional milestone
- Empirical historical success proportions (inclusive ≤ p / ≥ p, numerators and denominators, denominator 0 → unavailable; two different reference groups, not probabilities). Not part of the initial implementation.

## Clarifications before Milestone 2 (approved 2026-12-06)

### C1 — Classification with undefined boundaries
- `classifyPoints` must not report "between" when one or both boundaries are undefined. Extended region states:
  - both defined, both conditions hold → `gap`; lower applies → `below-lower`; upper applies → `above-upper`; neither applies → `between` (only when both boundaries are defined);
  - only the lower boundary defined (no historical failures at ≥ m) → `lower-only`;
  - only the upper boundary defined (no historical successes at ≥ m) → `upper-only`;
  - both undefined → `no-boundaries`.
- The engine already distinguishes an empty reference sample (`sampleSize` 0 / no rows) from empty success or failure groups (per-row `successes`/`failures` counts with the corresponding boundary `null`); the interface uses this. Attention cases: focus 2004–05 (empty sample), custom top-20 (upper undefined), narrow/empty rolling windows.
- Unit tests added for all five situations plus the three attention cases.

### C2 — Rolling historical windows
- Historical-period selector offers: All available seasons (default), Previous 5 / 10 / 15 / 20 seasons, relative to the focus season.
- Window of w seasons for focus start year y: `y − w ≤ historical year < y` (engine: `rollingWindowStart(focusYear, w)` = y − w passed as `eraStart`).
- When the window extends beyond the earliest eligible season, use the intersection with available eligible seasons; missing/excluded seasons reduce the sample and are never compensated by extending the window backwards.
- The interface displays the actual number of eligible historical seasons and the reference period. Eligibility rules unchanged (20-team balanced double round-robin, original 3-1-0, completed, strictly preceding). Other pages' filters untouched.

### C3 — Milestone 2 scope reminder
Current season default focus; no default team/objective/custom k (placeholders + informative empty state); approved objective set and custom range 1…N−1; both boundaries incl. undefined/unattainable/overlap; tooltips identify determining team-seasons; sample clearly reported; full navigation/build/update-workflow integration; bilingual; functional tests for empty state, selections, custom k, rolling windows, focus-season changes, undefined/overlap states, and chart/summary↔engine consistency.

## Milestone 2 task list

- [x] Clarification C1: extend `classifyPoints` (`lower-only` / `upper-only` / `no-boundaries`); engine + unit tests.
- [x] Clarification C2: rolling historical windows (`rollingWindowStart`, eraStart semantics); engine + unit tests (real-archive windows 10/20, clipping, missing-season reduction).
- [x] Create `src/pages/boundaries.html` and `src/boundaries.js`.
- [x] Register page in `scripts/build-pages.py` (PAGES + subnav), `src/templates/base.html` (nav), `scripts/update-embed.py` (TARGET_FILES + docstring).
- [x] Add `#boundaries` section to `src/pages/methodology.html` (EN + IT, incl. Knutson/@HVanBrewer attribution) so the page's method links resolve.
- [x] Styles: `src/site.css` (boundary colors light/dark, lines, markers, shading, legend keys, control-grid widths).
- [x] Translations: `src/site.js` (all new data-i18n keys + dynamic t() keys, EN/IT).
- [x] Functional tests `tests/boundaries-page.test.cjs` (9 tests); translation-coverage page lists extended (`tests/site.test.cjs`, `tests/test_site.py`).
- [x] Build, regression, headless-Chrome functional + layout validation.
- [x] Record results below; stop for user review before Milestone 3.

## Milestone 2 results (2026-12-06)

### Files created / modified
- Created: `src/pages/boundaries.html`, `src/boundaries.js`, `tests/boundaries-page.test.cjs`, generated `boundaries.html`.
- Modified: `src/boundaries-math.js` (classifyPoints states + `rollingWindowStart`), `scripts/build-pages.py`, `src/templates/base.html`, `scripts/update-embed.py`, `src/site.css`, `src/site.js`, `src/pages/methodology.html`, `tests/site.test.cjs` and `tests/test_site.py` (page lists only), plus regenerated root pages.
- Pre-existing uncommitted changes untouched; nothing committed.

### Interface
- Controls: season in focus (eligible seasons only, default current), team in focus (focus-season roster only, placeholder, preserved across season changes only if still eligible), objective (placeholder; championship / top-4 / top-5 / top-6 / avoid relegation / custom), custom position k (1…N−1, required when custom), rolling historical period (all / previous 5/10/15/20 seasons), show/hide lower and upper boundary checkboxes. No analysis runs until all required inputs are selected (informative empty state; custom k awaited explicitly).
- Chart: stepped dashed lower (purple) / upper (green) boundary lines with hover markers (m, boundary value, raw extreme, all determining team-seasons, eligible counts), shaded regions below/above clipped to avoid contradiction, a distinct neutral band for overlapping (L ≥ U) gap regions, focus trajectory with per-match markers and tooltips including the region classification, no extrapolation beyond the last played match, no lines across undefined boundary stretches, gridlines and axis labels, CSV export of the full series (locale-independent).
- Summary: latest-match table (matches, points, L, U, differences, eligible seasons and observations) plus a region-specific interpretation sentence and the empirical-extrema caution; status line reports focus season, team, objective, eligible season count and reference period.
- Empty states: missing selections; empty reference sample (focus 2004–05, narrow windows) — team trajectory still shown without boundaries, boundaries reported as absent (never 0).

### Test results
- Engine: `node --test tests/boundaries.test.cjs` **22/22** (incl. new undefined-boundary classification and rolling-window tests).
- Page: `node --test tests/boundaries-page.test.cjs` **9/9**: empty state; selection↔engine consistency (status, summary, chart markers incl. L(38)=30 and unattainable L(1)=−1); custom top-k waits for k and reproduces avoid-relegation (k=17) and championship (k=1); rolling windows (10 → 2016–17…2025–26; 20 clipped for focus 2009 → 5 seasons); focus-season change preserves/resets team; boundary visibility toggles; synthetic overlapping (gap) and upper-only rendering incl. interpretation text; Italian re-render; CSV export via parseCSV (schema, row count, L(10)=1, Crotone 2016 determinant).
- Full regression: `node --test tests/*.test.cjs` **91/91**; `python3 -m unittest` **11/11**; `python3 scripts/build-pages.py --check` **pass**.

### Headless Chrome validation (real browser, macOS)
- Functional harness (iframe, 9 checks, all ok, no JS errors): empty state; full selection renders with correct status/summary/chart; window-10 reference period; custom-k waiting and completion; focus 2004–05 empty-sample message; Italian re-render of status, summary table and chart tooltips. Live-feed refresh ran during checks (snapshot advanced 13→14 matches) without inconsistencies.
- Layout measurements (IT): no horizontal overflow at 1440/1280/1100/1099/760 px; ≥1100px uses 5 content-sized control columns (season 184 px, window 204 px in Italian), 1099 px falls back to the 3-column rule, 760 px to the 2-column mobile rule.
- Screenshots reviewed (dark theme): IT 1440 (empty state + controls), full chart with selections at 1280 (boundaries, shading, legend, summary table), EN 760. Consistent with the existing design system.
- Not performable in headless Chrome: native dropdown popup rendering, real touch interaction; interactive tooltips verified via the data-tip attributes and the shared wireTips mechanism.

## Graphical correction: y-axis minimum (approved 2026-12-06)

- Requested change: the visible plotting range must start at 0 (lowest displayed tick 0); portions of boundaries/shading below 0 clipped; dynamic upper limit preserved; statistical engine and boundary definitions unchanged; L = −1 stays valid in calculations, summary, tooltips of drawn points and CSV; the chart must never suggest a −1 boundary is 0.
- Implementation (display only, `src/boundaries.js`): `chartScales` now maps points with minimum 0 (`minPoints` removed); tick labels start at 0; the lower-boundary draw predicate additionally requires `value >= 0`, so L(1) = −1 is omitted from the drawing entirely (never drawn at 0) while remaining in `lastBoundaries`, the summary data and the CSV export. The lower shading predicate inherits the same run condition, so no band edge is clamped onto the axis. Engine and tests of the engine untouched.
- Tests updated/added (`tests/boundaries-page.test.cjs`): lowest tick is 0 and no negative tick label is rendered; no lower marker at m = 1; engine result still carries `rows[0].lower.value === -1`; CSV first data row keeps `"-1"`; previously passing assertions for L(38) = 30 unchanged.
- Validation: Node suite 91/91; Python suite 11/11; `build-pages.py --check` pass; headless Chrome harness (16 checks) ALL-OK in EN and IT incl. `win.eval` engine check and in-browser CSV blob check confirming `"-1"` retention; screenshot confirmed ticks 0/9/19/28/38/47 and the lower boundary drawn only from m = 6 (L = 0) onward. Two harness iterations were needed (iframe element polling; CSV field quoting) — both harness-side, no page failures.

## Milestone 3 task list

- [x] `src/site.js` translation coverage for the new page (delivered with Milestone 2; coverage test green).
- [x] `src/site.css` responsive rules for the page (delivered with Milestone 2; re-measured after the graphical correction).
- [x] Responsive fix found by measurement: at 1100 px the Italian control labels overflowed by 19 px because the 5-column override used non-shrinkable `max-content`; replaced with `repeat(5, minmax(0, auto))` + `select { max-width: 100% }` (columns stay content-sized, shrink only when needed).
- [x] `src/pages/methodology.html` `#boundaries` section EN + IT (delivered with Milestone 2); added one clause in both languages stating the chart plots only attainable totals, so a −1 boundary is omitted from the drawing but retained in summary/CSV.
- [x] `README.md`: `boundaries.html` added to the page list (with objective list, rolling windows, CSV, attribution) and the updater section now lists five updated pages.
- [x] Prose review for statistical correctness: no certainty claims; extrema-not-guarantees wording and limitations intact in EN + IT.
- [x] Validation: translation-coverage tests green; headless Chrome overflow measurements 1440/1280/1100/1099/760 px × EN/IT all zero overflow (5 columns ≥ 1100 px, 3 columns at 1099 px, 2 columns ≤ 760 px); full regression re-run after rebuild: Node 91/91, Python 11/11, `--check` pass; y-axis headless harness still ALL-OK.

## Milestone 3 results (2026-12-06)

- Files modified: `src/site.css` (grid fix), `src/pages/methodology.html` (one EN + one IT clause), `README.md` (page list + updater note), regenerated root pages (`methodology.html`, `boundaries.html`, others re-embedded identically).
- The only functional-code change in Milestone 3 is the CSS grid fix; `src/boundaries.js` was last touched by the approved graphical correction above; the statistical engine was not modified.
- Pre-existing uncommitted changes preserved; nothing committed.

## Milestone 1 task list

- [x] Save this plan (done at session start).
- [x] Implement `src/boundaries-math.js`.
- [x] Implement `tests/boundaries.test.cjs` (synthetic + real-data independent verification + parity + performance).
- [x] Run new tests; run full existing regression (`node --test tests/*.test.cjs`, `python3 -m unittest discover -s tests -p 'test_*.py'`); run `python3 scripts/build-pages.py --check` to confirm untouched build behaviour.
- [x] Record results below; stop for user review before Milestone 2.

## Milestone 1 results (2026-12-06)

### Files created
- `src/boundaries-math.js` (285 lines, pure/DOM-free engine).
- `tests/boundaries.test.cjs` (20 tests).

### Engine API
`matchPoints`, `isThreePointSeason`, `isCompleteRoundRobin`, `isEligibleSeason`,
`isEligibleReferenceSeason`, `eligibleFocusSeasons`, `seasonTrajectories`,
`finalStandings`, `objectiveThreshold` / `OBJECTIVE_THRESHOLDS`,
`seasonObservations`, `buildReferenceSample`, `computeBoundaries`,
`classifyPoints`, `focusTrajectory`, `historicalBoundaries`.

Eligibility is implemented structurally (20 clubs + 3-1-0 scoring from 1994–95 +
complete balanced double round-robin for reference use), not as a hard-coded
year list; the current incomplete season is eligible as focus season only.
Undefined boundaries are `null`; ties at extremes are fully preserved in
`determinants` (sorted by year, then name); `unattainable` flags L < 0 and
U > 3m; `classifyPoints` returns `below-lower` / `above-upper` / `between` /
`gap` (equality belongs to the boundary's region; the gap case is reported
explicitly rather than prioritizing one interpretation).

### Test results
- `node --test tests/boundaries.test.cjs`: **20/20 pass** (~0.13 s).
- Full existing regression: `node --test tests/*.test.cjs`: **80/80 pass**
  (60 pre-existing + 20 new; the pre-existing suite includes the uncommitted
  schedule-comparison/alternatives tests).
- `python3 -m unittest discover -s tests -p 'test_*.py'`: **11/11 pass**.
- `python3 scripts/build-pages.py --check`: **pass** (no build or page changes
  in this milestone; generated pages untouched).
- Performance: six full-archive boundary computations (22 completed eligible
  seasons, 440 team-season observations, m = 1..38) total **~13 ms**; well
  under interactive budgets, no offline precomputation needed.

### Coverage of the required validations
- Spec worked example: successes 10/15/20 vs failures 4/8/13 → L = 9, U = 14,
  with correct counts and determinants. ✔
- Ties at extremes (all determinants returned), determinant variation across m,
  equality classification at both boundaries. ✔
- Empty success / failure groups → `null` (never 0); L = −1 flagged unattainable;
  U > 3m flagged unattainable; gap/overlap cases (L = U and L > U) classified
  as `gap`. ✔
- Objective equivalences: custom k = 1/4/5/6/17 ≡ championship/top-4/top-5/
  top-6/avoid-relegation (deep-equal boundaries); k = 17 → exactly 3 failures;
  k = N = 20 → defined L, undefined U for every m, L(1) = −1. ✔
- Eligibility filtering (2-point era 20-club season, 18-club season, incomplete
  season excluded), era filtering (eraStart 0/2006/2007/2010/2011), focus-season
  and later-season exclusion (look-ahead prevention), empty reference sample for
  the earliest eligible focus season. ✔
- Objective-threshold errors (missing/zero k, unknown objective). ✔
- Real-data verification against an independent direct recomputation (own
  cumulative-points and ranking loops, not reusing the engine): samples and all
  38 boundary rows agree for focus 2026 (avoid-relegation, championship, top-6),
  focus 2015 (custom 5, avoid-relegation) and focus 2011 (custom 17). ✔
- `finalStandings` ↔ `buildTable` parity over all 22 eligible completed archive
  seasons (names and points). ✔
- 2026 focus trajectories vs truncated `buildTable` points. ✔
- 2026 sample shape: 22 reference seasons, 440 observations, 374/66 success/
  failure split per m, empirically non-decreasing L for avoid-relegation. ✔

### Selected real-data spot values (focus 2026–27, 22 reference seasons)
- Avoid relegation: L(10) = 1 (Crotone 2016 with 2 pts), L(19) = 8, L(30) = 15
  (Salernitana 2021), L(38) = 30 (Salernitana 2021, Hellas Verona 2022 with 31);
  U(10) = 16 (Sampdoria 2010 with 15), U(38) = 43 (Parma 2004 with 42).
- Championship: L(5) = 4 (Juventus 2015), L(19) = 38, L(38) = 81 (lowest
  reconstructed champion total 82: Inter 2009, Milan 2010, Napoli 2024);
  U(38) = 92 (Napoli 2017 with 91).
- These values were cross-checked by the independent recomputation test.

### Issues found and fixed during the milestone
- `isCompleteRoundRobin` initially required n−1 matches per club instead of
  2(n−1); caught by the real-data and synthetic sample tests and fixed.
- Test-side fixes only otherwise (vm-realm prototypes require `plain()` before
  deep comparison; focus-trajectory assertion used `>= minimum`).

### Pre-existing changes preserved
`README.md` and `src/site.css` modifications and all untracked schedule-comparison
files are untouched; only `src/boundaries-math.js`, `tests/boundaries.test.cjs`
and this plan file were added. Nothing committed.

## Milestone 4 task list and results (2026-12-06)

### Task 1 — Y-axis tick spacing (user-requested investigation)
- Convention survey: `overview.js`/`analysis.js` divide the range into 5 and round only the displayed values (can yield uneven labels such as 0, 9, 19, 28…); `early-season.js` selects a rounded step from `[1, 2, 2.5, 5] × 10^k` for fitted axes (nice ticks). The nice-step convention is the better fit for a points axis.
- Change (local to `src/boundaries.js`, shared utilities untouched): `chartScales` now derives a step from `[1, 2, 5, 10] × 10^k` at or above the even-division step, rounds the domain top up to the next step multiple (domain always accommodates every plotted value, including the +4 headroom), and renders ticks from 0 by step. The upper shading band fills to the rounded domain top. For the default 2026 avoid-relegation view (raw max 43 → headroom 47): ticks **0, 10, 20, 30, 40, 50**.
- Invariants kept: minimum tick 0; L = −1 still clipped from the drawing and retained in engine/summary/CSV; statistical quantities unchanged.
- Tests: `tests/boundaries-page.test.cjs` now asserts the six tick labels and even spacing inputs; full suite green.

### Task 2 — Smartphone layout (390 px, 360 px × EN/IT × light/dark × full/empty)
- Measurement note: headless Chrome clamps window widths to 500 px, so smartphone viewports were emulated by sizing the harness iframe to the target width (the iframe is the embedded page's CSS viewport); `win.innerWidth` confirmed 390/360 in every run.
- Results: 16/16 configurations with zero horizontal overflow, zero control-panel overflow, 2-column control grid (151 px columns at 390 px, 136 px at 360 px, toggles full-width), summary table fitting without scroll. Dropdown values truncate with the native ellipsis ("Evitare la retro…", "All available sea…") without overflowing.
- Screenshots reviewed: 360 px IT dark (full), 360 px EN light (full), 390 px IT light (empty state) — controls, chart, axis labels and the empty-state message render correctly in both themes.

### Task 3 — Comprehensive functional matrix (real browser, headless Chrome)
- 23 combinations, each verified for: engine inputs ↔ selections, status line ↔ engine counts, latest-match summary values ↔ engine rows (incl. "—" for absent boundaries), chart marker counts ↔ engine rows (lower markers only where value ≥ 0, upper markers where defined, focus markers = matches played), zero page JS errors:
  - Focus 2026–27 and historical 2009–10 × championship, top-4, top-5, top-6, avoid relegation, custom k = 1, custom k = 19 (= N−1), custom k = 10 (16 combos).
  - 2026–27 avoid relegation × windows 5/10/15/20 (4 combos), 2009–10 avoid relegation × window 20 (1 combo), 2004–05 avoid relegation × window 5 (empty reference sample: trajectory only, no boundary markers, "0 eligible seasons" status) (1 combo), 2026–27 custom k = 1 × window 10 (1 combo).
- Spot checks: L(38) determinants = Salernitana 2021–22, Hellas Verona 2022–23 (engine and rendered tooltip); custom k = 1 boundary series identical to championship; the 2004–05 empty-sample state renders without errors.
- Harness iterations: 4 (harness-side issues only — window option values are 0/5/10/15/20, objective values are championship/top-4/…, an NaN window comparison, a duplicate `const`; no page/engine failures).

### Task 4 — Data-update compatibility (non-destructive dry-run)
- The updater has no dry-run flag, so it was executed in a sandbox: script + the five target pages copied to a temp root (the script resolves its root from its own path). `--fetch` was blocked by macOS Python SSL certificate verification, so the documented local-CSV workflow was used: `curl` of the jsDelivr feed (135 rows) → `python3 update-embed.py results.csv`.
- Result: exit 0; "Built current season: 20 teams, 134 matches (through 2026-12-05)"; all five pages including **boundaries.html** updated (retrieved 2026-12-06). Repo checksums of the five pages unchanged by the dry-run; sandbox snapshot identical to the repo snapshot (feed unchanged at 134 matches).

### Task 5 — Performance
- Engine (`historicalBoundaries` over the full 23-season archive, Node vm): six full-archive analyses (5 predefined objectives + custom k) **≈ 12 ms warm** (22.8 ms first call incl. JIT), four windowed analyses (5/10/15/20) **≈ 7.6 ms**. Interactive recomputation on every control change remains far below perception thresholds; no offline precomputation needed.

### Task 6 — Final regression and theme check
- Node suite **91/91**, Python suite **11/11**, `build-pages.py --check` **pass**, y-axis headless harness (18 checks incl. nice ticks) **ALL-OK** EN+IT, light-theme desktop screenshot reviewed (boundaries, shading, ticks, 5-column controls render correctly on the light palette).

### Checks not performable headlessly
- Native dropdown popup rendering and touch/pointer interaction (verified only via DOM values/events); hover tooltip positioning (verified via the shared wireTips mechanism and data-tip attributes); real mobile browsers/DPR; live-feed behaviour beyond the sandbox dry-run.

## Final adjustments (approved 2026-12-06)

### 1. Control panel layout
- HTML (`src/pages/boundaries.html`): the two boundary-visibility checkboxes are wrapped in a single `<div class="boundary-toggles">` container (one grid item at every width, so the checkboxes never separate); the control grid received `id="boundaries-controls"`.
- JS (`src/boundaries.js`): the existing custom-k visibility toggle now also toggles a `with-k` class on the control grid (via `$("boundaries-controls")`, vm-test-safe).
- CSS (`src/site.css`, page-scoped): at ≥1100 px the grid uses content-sized columns (same principle as the early-season controls): four dropdowns plus the checkbox group on one row; the group is stacked vertically, left-aligned and vertically centred against the dropdown row. While custom top-k is visible, the k selector takes a second-row slot (`grid-row: 2; grid-column: 1`) so every dropdown keeps enough width for its longest option text in English and Italian (a first attempt using a sixth track clipped "Tutte le stagioni disponibili" at 1280 px Italian — fixed on the second attempt with the second-row slot). Selects gained `text-overflow: ellipsis` and tighter padding as a fallback; column gap 16 px. Below 1100 px the base responsive grids are unchanged, with the checkbox group behaving as one item everywhere.
- Tests: `tests/boundaries-page.test.cjs` asserts the grouped container (source-level check) and the `with-k` class transitions; `tests/helpers.cjs` classList stub upgraded to a functional implementation (add/remove/toggle/contains) — API-preserving.

### 2. Verification of statistical definitions
- The approved definitions are `L(m) = min{P : A=1} − 1`, `U(m) = max{P : A=0} + 1`. Verified as implemented and documented correctly everywhere: engine `computeBoundaries` (`lower.value = minSuccess − 1` over successes, `upper.value = maxFailure + 1` over failures), unit tests (spec example L=9/U=14; real anchors L(38)=30 with min-success 31, U(38)=43 with max-failure 42; L(1)=−1 from an all-success sample), Historical Boundaries page descriptions, Methodology section (EN line and IT line), tooltips ("boundary value · extreme total", direction-neutral), summary interpretations via `classifyPoints`, CSV export (values + raw extremes + determinants), README (no formulas stated) and this plan (line with the exact formulas). The inversion appeared only in the prose of the assistant's final report, not in any file. No changes made.

### 3. Validation of the adjustments (headless Chrome, real browser)
- New harness (`sa-m5-check`): per configuration verifies empty state, predefined-objective render, both checkboxes (hide lower / hide upper / restore, legend sync), custom top-k visible + `with-k` + engine inputs, summary preserved, and layout measurements (overflow, columns, toggle group on the dropdown row ≥1100 px, stacked + left-aligned checkboxes, single-line labels, select widths).
- **28/28 configurations ALL-OK**: widths 1440/1280/1100/1099/760/390/360 px × EN/IT × light/dark. Zero horizontal overflow everywhere; single-line control labels at all desktop widths and languages (verified 18 px label heights); dropdown texts fully visible incl. the longest Italian options with custom-k visible; screenshots reviewed (1440 EN light, 1280 IT dark with custom-k).
- Regression after the changes: Node suite 91/91, Python suite 11/11, `build-pages.py --check` pass, y-axis harness ALL-OK (EN+IT), 23-combination functional matrix MATRIX-OK.

## Project status: COMPLETE (Milestones 1–4 plus approved final adjustments; independent final review and approved corrections below; deferred optional milestone and the separate data-quality audit not started, pending explicit approval).

## Outstanding issues / notes

- Historical-period cutoff options for the UI are a minor Milestone 2 choice (proposed: all / since 2009–10 / since 2014–15).
- Engine `finalStandings` mirrors the `buildTable` ordering; parity is enforced by test so the two implementations cannot drift.


## Independent final review and approved corrections (2026-12-06)

An independent review (plan treated as specification; code, tests and data inspected
separately) confirmed the statistical engine against the approved definitions with a
from-scratch recomputation (own cumulative-points loops, own ranking, own boundary
loops over the embedded archive): all 38 boundary rows for focus 2026 avoid-relegation
and championship, custom k = 1/4/5/6/17/19, windows 5/10/15/20, focus 2015 custom 5,
focus 2009 window-20 clipping (5 seasons), classification probes and all documented
determinants (Salernitana 2021, Hellas Verona 2022, Parma 2004, FC Crotone 2016,
Sampdoria 2010, Juventus 2015, Inter 2009, Milan 2010, Napoli 2024, Napoli 2017)
reproduced exactly. No gap rows occur in the real data at the tested thresholds; the
gap rendering is validated synthetically. Node 91/91, Python 11/11, `--check` pass at
review time. Findings (user-approved):

1. **Major — malformed methodology contents sidebar.** Inserting the `#boundaries`
   link had consumed the `<a` of the Validation link (`…</a>href="#validation"…`),
   rendering raw text instead of a link on `methodology.html` in both languages.
2. **Minor — CSV export invented a region for unplayed matches.** For m beyond the
   focus team's played matches, `classifyPoints(undefined, row)` fell through to
   "between", so future-match rows carried `focus_points=""` but a fabricated
   `focus_region`.
3. **Optional** — intro metaphor ("point of no return") stronger than the careful
   extrema framing elsewhere; analytics `trackFilter` does not capture the new
   control ids; `isCompleteRoundRobin` checked totals and per-club counts but not
   the pairwise home-and-away structure (hypothetical until fixture-anomaly work).

### Implemented corrections (approved 2026-12-06)

- `src/pages/methodology.html`: restored `<a href="#validation" …>` in the contents
  sidebar; pages regenerated (`build-pages.py`, `--check` pass). Regression test
  added (`tests/site.test.cjs`): the sidebar of the source template and the generated
  page must list exactly the expected fragment links, every fragment must exist as a
  section id, no anchor opening tag may be swallowed, and all contents-link
  data-i18n keys must have Italian translations.
- `src/boundaries.js` (`exportBoundaries`): matches the focus team has not played
  export empty `focus_points` and empty `focus_region` (no region assigned to an
  unobserved total); boundaries, determinants, successes/failures and eligible
  counts are exported for all 38 rows. Regression test added
  (`tests/boundaries-page.test.cjs`, incomplete focus season 2026–27): unplayed rows
  have empty focus fields, played rows keep their points and their engine
  classification, historical columns are complete for every row.
- Subtitle (`src/pages/boundaries.html` + `src/site.js`): replaced with
  "Compare a team's points trajectory with historical boundaries for achieving a
  season objective." / "Confronta la traiettoria dei punti di una squadra con le
  soglie storiche per il raggiungimento di un obiettivo stagionale."; old key
  removed; attribution unchanged. Verified rendering in headless Chrome EN + IT.
- `src/boundaries-math.js` (`isCompleteRoundRobin`): additionally requires each of
  the n(n−1) ordered pairings to host exactly once (every pair meets exactly twice,
  once at each ground). Regression test added (`tests/boundaries.test.cjs`): a
  corrupted fixture list with intact totals and per-club counts (duplicate home
  fixture for one pair) passes the old conditions and is rejected by the
  strengthened check; all 22 eligible completed archive seasons remain eligible and
  the verified boundary anchors (L(38)=30, U(38)=43, sample 440) are unchanged.
- Not implemented (deferred by decision): analytics capture of the new control ids;
  empirical success proportions; data-quality audit.

### Final validation of the corrections

- Node suite **94/94** (91 + 3 new regression tests), Python suite **11/11**,
  `python3 scripts/build-pages.py --check` **pass**.
- Independent from-scratch recomputation re-run after the engine change: **all
  checks passed** — eligibility, reference samples and boundary results unchanged.
- Headless Chrome (real browser): methodology sidebar renders all eight entries with
  resolvable fragments and no stray text in EN and IT; boundaries page intro renders
  the new subtitle in EN and IT.
- CSV probe (incomplete focus season): unplayed rows `focus_points=""`,
  `focus_region=""`; played rows unchanged (m=1 "between", m=13 "above-upper").
- Git status file set identical to the pre-review state (boundaries files untracked
  as before; pre-existing uncommitted changes untouched).
