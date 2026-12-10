# Plan — Historical data audit and recovery

Status: **M0 approved and in progress** (approved 2026-12-06). Milestones M1+ await
explicit approval after each review. Investigation phase is complete; findings are
summarized here and in `docs/historical-data-audit-m0.json`.

## Objective

Maximize historical coverage of the Serie A Observatory archive without compromising
data quality, statistical correctness or reproducibility, by recovering eight
excluded/missing seasons (1934–35, 1946–47, 1947–48, 1952–53, 1965–66, 1982–83,
1991–92, 2001–02; 2,504 matches) whose exclusions trace to mechanical source
defects, while retaining the exclusion of the exceptional three-phase wartime
championship 1945–46 and the wartime absences 1943–44 and 1944–45 (no championship).

The Historical Boundaries feature (commit 0db670d) and its approved methodology are
preserved unchanged: eligibility remains 20 clubs + balanced double round-robin +
original 3-1-0 scoring from 1994–95, so **none of the recovered seasons becomes
boundaries-eligible** (all are 2-point era, 16/18/21 teams).

## Approved recovery strategy

1. Re-date provably misdated fixtures (1934‑35: 8 rows → 1935‑02‑14; 1947‑48: 170
   rows per the verified RSSSF/Transfermarkt calendar; 1982‑83: 8 rows; 1991‑92:
   9 rows; 2001‑02: 1 row) — evidence-based, fixture-specific; engsoccerdata dates
   are kept wherever corroborated (Transfermarkt confirms most of them).
2. Re-attribute the 1946‑47 make-up matchday (10 rows misfiled under season 1947,
   actual date 1947‑07‑06 per RSSSF + Transfermarkt).
3. Correct four home/away reversals (1952‑53 Novara–Pro Patria; 1965‑66
   Juventus–Torino and Cagliari–Bologna; 1947‑48 Napoli–Alessandria), each verified
   by two independent transcriptions (RSSSF + Wikipedia results grids) and, where
   Transfermarkt disagrees with the correction, by structural impossibility proof
   (the same club recorded as home team for both legs of a pairing).
4. Add the 40 missing 1947‑48 fixtures (matchdays 39–42, 13/20/27 June and
   4 July 1948), scores verified identical in RSSSF and Transfermarkt.
5. Include all eight seasons in the archive; keep exclusions only for 1945‑46
   (exceptional format) and the two wartime absences; rewrite exclusion reasons
   (EN/IT) accordingly.
6. Regenerate derived artifacts (`PRIOR_CALIBRATION`, early-season inputs) and
   quantify statistical impact; Historical Boundaries output must be unchanged.

## Corrections manifest (M1)

`data/history-corrections.json`, one entry per correction:

- `id` — unique correction identifier.
- `type` — `redate` | `reseason` | `swap-home-away` | `add-fixture`.
- `season` — affected starting-year label.
- `original` — the exact original record (unambiguous match required).
- `corrected` — corrected or additional record.
- `explanation` — description of the anomaly.
- `sources` — direct source URLs.
- `attribution` — source credit line.
- `uncertainty` — explicit notes where evidence is incomplete.

Builder failure conditions: an `original` record cannot be located, matches more
than one record, or a computed anomaly is not covered by the manifest. The raw
input is never modified. After the raw inputs and manifest are fetched once, the
corrected archive must be reproducible **offline**.

### Correction counts (reconciled; final figures derived from the manifest)

From M1 the authoritative figures are derived programmatically by
`scripts/check-corrections.cjs`. **Final figures (M4 manifest, regenerated M6
with the documented id convention and corrected source retrieval dates;
sha256 4c1a425e45fd19cb80dd8abf303469422099151df13e6051cd6220b45c0ad9fb): 255
corrections = 200 date-only re-dates + 10 re-attributions (season+date) + 4
home/away swaps + 40 added fixtures + 1 approved score correction
(1934-35 Alessandria-Roma 1-6); 215 unique existing records affected; 237
individual field modifications; 40 added records.** Per season (final):
1934‑35 = 8 re-dates + 1 score correction; 1946‑47 = 10 re-attribute+re-date
(records reassigned from 1947); 1947‑48 = **174 date-only re-dates** (17 whole
rounds plus the Saturday fixture Salernitana–Lazio of matchday 2) + 1 swap +
40 additions; 1952‑53 = 1 swap; 1965‑66 = 2 swaps; 1982‑83 = 8 re-dates;
1991‑92 = 9 re-dates; 2001‑02 = 1 re-date. The M1-era figures below (197/171
re-dates, 251 corrections, 233 modifications) are historical M1 estimates,
superseded by the final manifest — see `data/history-corrections.json` and
`docs/historical-data-audit-m4.json` for the authoritative counts.

Historical M1 reconciliation record: 211 unique existing records affected
(197 date-only corrections; 4 home/away swaps; 10 re-attributions), 233
individual field modifications, 40 added records; 1947‑48 was then estimated
at 171 re-dates + 1 swap + 40 additions.

### Per-season accounting (derived by `scripts/check-corrections.cjs`)

Grouped by ORIGINAL season (the reassignment of ten records from 1947 to 1946
counts once as "out" of 1947 and once as "in" to 1946 — never double-counted
within one season):

| season | raw fixtures (raw roster) | date-only | swaps | in | out | added | resulting fixtures (teams) |
|---|---|---|---|---|---|---|---|
| 1934 | 240 (16) | 8 | 0 | 0 | 0 | 0 | 240 (16) |
| 1946 | 370 (20) | 0 | 0 | 10 | 0 | 0 | 380 (20) |
| 1947 | 390 (23 raw names) | 174 | 1 | 0 | 10 | 40 | 420 (21) |
| 1952 | 306 (18) | 0 | 1 | 0 | 0 | 0 | 306 (18) |
| 1965 | 306 (18) | 0 | 2 | 0 | 0 | 0 | 306 (18) |
| 1982 | 240 (16) | 8 | 0 | 0 | 0 | 0 | 240 (16) |
| 1991 | 306 (18) | 0 | 0 | 0 | 0 | 0 | 306 (18) |
| 2001 | 306 (18) | 1 | 0 | 0 | 0 | 0 | 306 (18) |

(1947‑48 date-only corrected from the M1 estimate of 171 to the final
manifest count of **174**; totals: 200 date-only re-dates + 10 re-attributions
+ 4 swaps + 40 additions + 1 score correction = 255 corrections. The 1934‑35
score correction affects no fixture count.)

Note: **1934‑35 is a complete championship as recorded** — 16 teams, 240 raw
records, 240 distinct ordered pairings = exactly the 16×15 double round-robin;
after the eight approved date corrections it is a complete double round-robin
with no same-date club clashes (regression-tested). An earlier statement of
"66 missing fixtures" (first M1 report only) was an erroneous comparison against
an 18‑team 306‑fixture format and appears in no project file. Season 1947 raw
roster shows 23 names because the misfiled make-up round introduces two phantom
clubs; the corrections remove both (21 teams × 20 = 420).

## Open decisions — RESOLVED and approved (2026-12-06)

1. **1982–83 round ordering (20 vs 27 March 1983) — APPROVED: Transfermarkt
   ordering.** Additional evidence supplied by the project owner and verified
   where technically possible: Inter's official website (Inter‑Cesena 3‑1 on
   20/03/1983, https://www.inter.it/it/match_center/1765/inter-cesena; Genoa‑Inter
   2‑3 on 27/03/1983, https://www.inter.it/it/match_center/4713 — official club
   records; pages are JS‑rendered, so automated retrieval could not confirm the
   1983 content in this environment), BDFutbol (Genoa 2‑3 Inter, 27/03/1983,
   explicitly matchday 25, https://www.bdfutbol.com/p/p.php?id=653299 — confirmed
   by automated retrieval), inter‑calcio.it ("27‑03‑1983 Genoa‑Inter 2‑3",
   https://www.inter-calcio.it/archivio_partite_inter_genoa.html — confirmed by
   automated retrieval) and Fondazione Genoa's head‑to‑head PDF (403 to automated
   retrieval; externally corroborated (project-owner supplied), not independently retrieved by the implementing agent). The RSSSF disagreement is recorded
   on every affected fixture; the club‑specific official evidence decides.
   Remaining fixtures of both rounds cross‑checked against the same sources.
2. **1991–92 round ordering (15 vs 22 September 1991) — APPROVED:
   Transfermarkt/BetExplorer ordering.** Additionally supported by FBref
   (externally corroborated (project-owner supplied), not independently retrieved by the implementing agent; 403 to automated retrieval):
   https://fbref.com/en/comps/11/1991-1992/schedule/1991-1992-Serie-A-M-Scores-and-Fixtures —
   Fiorentina 1‑2 Foggia and Juventus 1‑1 Milan on 15/09/1991; Roma 0‑0 Genoa and
   Sampdoria 4‑0 Inter on 22/09/1991.
3. **Cagliari–Bologna 1965‑66 — APPROVED: Cagliari 1‑3 Bologna on Sunday
   23 January 1966 (date retained).** Additional specialist evidence:
   storiadelcagliari.it detailed match report with lineups, scorers and referee
   (https://www.storiadelcagliari.it/1965-1966/campionato/serie-a/diciottesima-giornata/cagliari-bologna.php
   — confirmed by automated retrieval). The Transfermarkt midweek hint is
   recorded as uncertainty in the manifest.
4. **Salernitana–Lazio 1947‑48 (Saturday fixture of matchday 2) — APPROVED:
   played Saturday 20/09/1947** (avoiding Salerno's patron‑saint celebrations).
   Evidence: solosalerno.it (citing Carella, "Salernitana 1919/1989", Boccia
   Editore 1989 — confirmed by automated retrieval), salernitananews.it,
   it.wikipedia season page; Transfermarkt per‑fixture date agrees.
5. **Raw input — APPROVED:** the pinned engsoccerdata CSV stays untracked until
   redistribution terms are clarified; reproducibility is guaranteed by
   `scripts/fetch-raw-history.cjs` (retrieves the exact pinned git blob via the
   GitHub API, verifies blob hash and SHA‑256, rejects unexpected versions,
   stores the file in the documented git‑ignored location, and needs no internet
   access afterwards).

## Milestones

### M0 — Baseline reproduction and evidence verification *(complete, approved)*

- Tasks: pin the raw input (untracked) and verify checksums; implement
  `scripts/build-history.cjs` reproducing the embedded engsoccerdata archive
  (85 seasons) with team-name mapping, (date, home-index) match ordering, season
  labels, validation and the exclusion register; equivalence verification against
  the embedded reference; deterministic-output test; complete 1947‑48 42-matchday
  reconciliation (programmatic, in `docs/historical-data-audit-m0.json`); evidence
  attempts for the open decisions; licensing assessment.
- Files: `data/raw/*` (untracked), `scripts/build-history.cjs`,
  `tests/history-baseline.test.cjs`, `docs/historical-data-audit-m0.json`,
  `PLAN-historical-data-audit.md`, `.gitignore` (ignore rules only).
- Acceptance: fixture-level equivalence (team names, scores, dates, ordering) for
  all 85 seasons; exclusion register reproduced exactly; no existing dataset,
  page, derived artifact or the updater modified; all output written to `build/`
  (ignored); deterministic across runs; unexpected validation failures reported,
  never silently excluded; 2025‑26 (Openfootball) and live 2026‑27 (Open
  Matchday) seasons untouched; compatibility with `update-embed.py` preserved.

### M1 — Raw inputs and corrections manifest *(complete; results below)*

**Status: complete (2026-12-06), awaiting review.**
*(Note: the correction counts in this M1 section are the M1-era figures; the
final manifest counts are 255 corrections / 215 records / 237 modifications /
40 additions, with 174 date-only re-dates for 1947-48 — see "Correction
counts" above and `docs/historical-data-audit-m4.json`.)*

Deliverables:

- `data/history-corrections.json` (schema `history-corrections/1`): 251
  corrections — 197 re-dates, 10 re-attributions (season+date), 4 home/away
  swaps, 40 added fixtures — across the 8 recovered seasons. Every entry has a
  unique id (`REDATE-1947-001` … `ADD-1947-040`), an unambiguous original record
  `(season, date, home, away)` with agreeing scores, a source list, an
  explanation and, where relevant, an uncertainty note. A 33-entry source
  registry records every URL, retrieval date and attribution, including the
  nature of each source (primary transcription, aggregation, club archive,
  independent transcription of a printed almanac, user-verified but not
  machine-retrievable). Disagreements (RSSSF vs Transfermarkt/BetExplorer/FBref
  for both disputed orderings) and the Transfermarkt contradictions (Cagliari
  midweek hint, matchday-2 typo cell) are documented on the affected entries and
  in the manifest `seasonNotes`.
- `scripts/build-corrections.cjs`: deterministic generator; validates every
  definition against the raw CSV (exactly one original row per correction; no
  additions colliding with existing rows) before writing; output byte-identical
  to the committed manifest (asserted by test).
- `scripts/history-corrections.cjs`: shared library — `loadManifest` (schema,
  ids, sources), `locateOriginal`, `fieldDiff`, `applyCorrections`,
  `deriveCounts`.
- `scripts/check-corrections.cjs`: standalone validator; derives all counts
  from the manifest; exit 1 on any problem.
- `scripts/fetch-raw-history.cjs`: acquisition of the pinned raw input (GitHub
  git-blob API; verifies git blob hash AND sha256; rejects unexpected versions;
  `--from <file>` alternative for manual acquisition; idempotent).
- `scripts/build-history.cjs`: now rejects unexpected raw-input versions and
  fails with an explicit, informative error when the raw input is absent.
- `tests/corrections.test.cjs`: 9 tests (schema/scope/swaps; unambiguous
  original matching; programmatic counts; corrected-archive structure;
  generator reproducibility; fetch-script tamper rejection; missing-input
  error). Tests that need the raw input are clearly reported as skipped when it
  is absent.

**Programmatically derived counts** (scripts/check-corrections.cjs):

- 251 corrections; **211 unique original records**; **233 individual field
  modifications** (197 date-only × 1 + 10 re-attributions × 2 + 4 swaps × 4 —
  every swap involves differing scores, so home, away, hg and vg all change);
  **40 added fixtures**.
- Field modifications are derived by strict comparison of original vs corrected
  records over (season, date, home, away, hg, vg). Estimates of 225 (M0) and
  231 (first M1 report — which wrongly placed the 1952‑53 swap on the symmetric
  2‑2 leg of 21/12/1952) are superseded; the approved correction applies to the
  03/05/1953 record (Novara–Pro Patria 3‑2 → Pro Patria 2‑3 Novara, per the
  RSSSF round of 03 mag 1953 and the Wikipedia grid), while the 21/12/1952
  record (Novara–Pro Patria 2‑2) is confirmed correct and untouched. A targeted
  regression test pins both fixtures.
- Per season (corrections / field modifications / additions): 1934‑35 = 8/8/0;
  1947‑48 = 222/195/40 (171 re-dates incl. the Saturday fixture of matchday 2,
  10 re-attributions, 1 swap, 40 additions); 1952‑53 = 1/4/0; 1965‑66 = 2/8/0;
  1982‑83 = 8/8/0; 1991‑92 = 9/9/0; 2001‑02 = 1/1/0. Full original-vs-corrected
  per-season accounting table above.
- Corrected archive structure verified: 1946‑47 → 380 fixtures / 20 teams;
  1947‑48 → 420 fixtures / 21 teams (21×20 ordered pairs, matchdays 39–42
  present); 1934‑35, 1982‑83 → 240/16; 1952‑53, 1965‑66, 1991‑92, 2001‑02 →
  306/18; no same-date club clashes, no duplicate directed pairings in any
  recovered season; 1945‑46 untouched.
- No correction touches a season outside the eight recovered ones; nothing is
  removed, duplicated, interpolated or invented.

Evidence policy unchanged: no third-party page copies in the repository; URLs,
retrieval dates, concise factual evidence and attribution only. Transfermarkt:
verification only, never redistributed. engsoccerdata raw CSV stays untracked
(RSSSF permits copying with acknowledgement; Wikipedia is CC BY-SA with
attribution).

**Post-review corrections (2026-12-06):** (1) the 1952‑53 home/away swap was
moved from the 21/12/1952 record to the 03/05/1953 record (see above) after
direct verification of the RSSSF round texts; (2) the 1934‑35 season was
re-verified as complete (16 teams, 240/240 fixtures) — the "66 missing
fixtures" statement in the first M1 report was an 18‑team comparison error and
is corrected; (3) the source registry now carries an explicit authority class
per source, and inter-calcio.it is clearly distinguished from Inter's official
website (independent fan-maintained archive, not an official club source);
(4) per-season accounting (original vs corrected season grouping) is derived
programmatically by `scripts/check-corrections.cjs`.

**Scoring methodology (reconfirmed):** the manifest carries dates, home/away
assignments and scores only — no points. The previously approved distinctions
remain in force and untouched by M1: historical match-earned points = 2W+D,
standardized points = 3W+D, official historical points subject to
administrative adjustments; no existing statistical methodology is modified
(any integration happens in M4 and stops for review).

### M2 — Reproducible corrected-dataset builder and validation *(complete; results below)*

**Status: complete (2026-12-06), awaiting review.**

Implementation (all in `scripts/build-history.cjs` + the shared corrections
library — no new files, no new dependencies):

- **Baseline mode (unchanged, retained):** `node scripts/build-history.cjs
  [--input <csv>] [--output <json>] [--verify]` reproduces the original archive
  exactly (85 seasons / 26,012 fixtures / 9-entry exclusion register) and
  verifies equivalence against the embedded reference.
- **Corrected mode (new):** `node scripts/build-history.cjs --corrected
  [--manifest <json>] [--output <json>]` applies `data/history-corrections.json`
  and writes `build/history/corrected.json` (isolated, git-ignored output
  directory only).
- `validateSeasonStrict()` — strict per-season validation: roster, expected
  fixture count (n×(n−1)), exactly one fixture per ordered pair, 2(n−1) matches
  per team, integer non-negative scores, ISO-valid dates, no same-date club
  clashes, unique (date, home-index) ordering keys (guarantees deterministic
  chronological order; the derived match array's sortedness is additionally
  asserted).
- `buildCorrected()` — applies the manifest (hard failure if an original record
  is missing, ambiguous, double-targeted or score-mismatched), recovers the
  eight approved seasons (hard failure if any fails strict validation),
  excludes 1945‑46 **only** if its baseline reasons match the intentional
  register exactly, reports 1943‑44/1944‑45 separately as wartime absences (no
  championship played — distinct from format exclusions), and asserts the
  record-accounting identity.
- `diffAgainstBaseline()` — programmatic before/after summary; the CLI hard-fails
  if any previously included season changed, if the recovered set differs from
  the approved eight, or if the exclusion register differs from `[1945]`.
- The library now also fails when a correction's original record is absent
  ("the input may already be corrected"), so an already-corrected dataset can
  never be silently re-corrected; checksum verification rejects any non-pinned
  input before that.

Validation results:

- **Baseline reconstruction:** 85 seasons / 26,012 fixtures / 9-entry register;
  `--verify` IDENTICAL against the embedded reference (unchanged tests pass).
- **Corrected archive:** **93 included seasons, 28,516 fixtures**; recovered
  seasons exactly as approved: 1934‑35 16/240, 1946‑47 20/380, 1947‑48 21/420,
  1952‑53 18/306, 1965‑66 18/306, 1982‑83 16/240, 1991‑92 18/306, 2001‑02 18/306
  (2,504 newly included fixtures). All pass strict validation.
- **Record accounting:** 28,824 raw + 40 added = 28,516 included + 348
  intentionally excluded (1945‑46) — asserted by the builder and tests; every
  input record accounted for, nothing silently dropped, duplicated or
  reassigned beyond the manifest.
- **Remaining intentional exclusions:** 1945‑46 only (exceptional three-phase
  format, 348 fixtures, register reasons unchanged). 1943‑44 and 1944‑45 are
  wartime absences (zero records), documented separately.
- **Difference summary:** 85/85 previously included seasons identical in every
  field (identifiers, team names and ordering, dates, home/away, scores,
  fixture ordering, source metadata); added seasons = the approved eight;
  exclusion register 9 entries → `[1945]`.
- **Determinism/idempotence:** independent executions byte-identical (function
  level and CLI level); repeated builds do not accumulate corrections; the raw
  CSV and manifest are unchanged by builds; no network access in the build
  path (offline after acquisition); output only in `build/history/`.
- **Failure-mode tests** (`tests/corrected-history.test.cjs`, 14 tests): all
  approved cases covered on synthetic fixtures — nonexistent original record,
  ambiguous (duplicated) original record, two corrections on one record,
  incorrect expected original score, duplicate added fixture, missing fixture /
  unexpected validation failure, invalid directed pairing; checksum mismatch
  and missing-input cases were already covered in `tests/corrections.test.cjs`
  (not duplicated). Full suites: Node **126/126 pass**, Python **OK**.

### M2.5 — Supplementary 1947-48 chronological investigation *(APPLIED 2026-12-06)*

Requested during M3 planning (2026-12-06) and **approved by the project owner on
2026-12-06**: all 420 scores agree across the corrected archive, the complete
BDFutbol calendar and RSSSF; 17 fixture-date discrepancies were found, of which
**16 were approved and applied** (MD12 Atalanta-Lucchese → 14/12; MD15
Salernitana-Genoa → advance 09/11/1947 — the M0 "Transfermarkt typo"
characterization is withdrawn; MD16 Pro Patria-Alessandria and Lucchese-Sampdoria
→ 06/01, the latter corroborated by calcio-seriea.net whose upstream independence
is not established; MD20 Alessandria-Sampdoria → 04/04; MD23 Bologna-Lucchese →
04/03 and Vicenza-Alessandria → 11/03; MD30 spread 15/17/17/17/17/17/21/21/22/04
around the 18 April election) and **1 intentionally kept** (MD2 Salernitana-Lazio
stays 20/09 per previously approved evidence). Explicit decisions: Inter-Livorno
retained 15/04 (Inter official match centre and inter-calcio.it say 17/04 —
documented; the La Nuova Stampa 16/04 citation is recorded as a citation only,
the scan not directly inspected); Bologna-Vicenza adopted 17/04 provisionally
(Bologna official archive says 15/04 and mislabels the matchday — documented);
Juventus-Napoli and Roma-Lazio keep the raw 21/04 label and therefore need no
correction. Statistical sensitivity (dual scoring, 2W+D and 3W+D): only Genoa,
Salernitana, Sampdoria, Alessandria and Bologna have any points-after-n
trajectory change (max swing 2 pts under 2W+D, 3 under 3W+D, limited n-ranges);
final tables and reconstructed standings unchanged for all 21 teams under both
conventions; zero same-date clashes. Details and accounting:
`docs/historical-data-audit-m3-proposals.json` (status: APPLIED).

### M3 — Recovery and independent season-level validation *(COMPLETED 2026-12-06; targeted addendum completed 2026-12-07)*

Corrected 8-season dataset; manifest amendments applied relative to the **original
pinned raw dataset** (251 → **255 corrections**: 200 redate, 10 reseason, 4
swap-home-away, **1 correct-score** (new explicit type), 40 add-fixture; **215
affected original records**, **237 field modifications**, 40 additions; unique
original-record matching preserved, no double-targeted records).

Reconciliation of the 2026-12-06 amendment (251 → 254): **+5 new** affected
records, **2 modified** (MD23, not added), **−2 removed** (MD30 Juventus-Napoli
and Roma-Lazio keep the raw 21/04 label) = **net +3** (the earlier "+5"
shorthand was a reporting error and is corrected here). The approved 1934-35
score correction adds the final +1 (254 → 255).

Independent validation of **all eight recovered championships** against RSSSF
round-by-round records (compiled from contemporary newspapers, independent of
engsoccerdata), reproducible via `scripts/validate-recovered-seasons.py` with
results in `docs/historical-validation-m3.json` (allowlisted RSSSF page
artifacts only):

- **Fixture scores vs RSSSF: 2,504/2,504** after the approved score correction
  (1946-47 380/380; 1947-48 420/420 plus 420/420 Transfermarkt and 420/420
  BDFutbol; 1952-53 306/306; 1965-66 306/306; 1982-83 240/240; 1991-92 306/306;
  2001-02 306/306 with the printed final table identical in every field (3W+D);
  1934-35 240/240). Transfermarkt cross-checks: 1947-48 420/420, 1982-83
  240/240, 1991-92 306/306 exact; the three remaining TM differences (1952
  Torino-Palermo score, 1952 Pro Patria-Novara and 1965 Torino-Juventus
  orientations) are all resolved in the archive's favour by RSSSF match
  records/BDFutbol and documented.
- **Scoring conventions (explicit):** the validator uses the historically
  appropriate convention per season — **2W+D for every recovered season through
  1991-92; 3W+D for 2001-02** (not part of the two-point era). The Observatory's
  standardized cross-era reconstruction (3W+D) is a separate computation.
  Historical Boundaries eligibility is unchanged: 2001-02 is ineligible because
  it has 18 teams, not because of its scoring system.
- **1934-35 score correction (APPLIED 2026-12-07):** Alessandria-Roma (6 Jan
  1935, matchday 11) corrected 1-1 → 1-6 as the manifest's first `correct-score`
  entry (only `vg` changes; the type forbids touching date/home/away/hg).
  Sources: RSSSF (scorers internally consistent), Transfermarkt, Almanacco
  Giallorosso and the Adamoli archive (retrieved 2026-12-07: "6 gennaio 1935 —
  Alessandria-Roma 1-6"; post-matchday-11 table Roma 16, Alessandria 10),
  BDFutbol match page (lineups, referee, stadium, seven goals; automated
  retrieval blocked with HTTP 403, content recorded as verified by the project
  owner). No upstream-independence claims. **Full statistical impact**
  (supersedes the erroneous "goal-difference only" statement): under historical
  2W+D — Alessandria D 6→5, L 12→13, GA 43→48, GD −5, **30→29 pts, 7th→8th**;
  Roma W 13→14, D 8→7, GF 58→63, GD +5, **34→35 pts, 4th unchanged**; Napoli
  8th→7th on the 29-point GD tie-break. Under standardized 3W+D — Alessandria
  42→41 pts, 6th→7th; Roma 47→49 pts, 4th unchanged; Bologna 7th→6th on the
  41-point tie-break. The corrected archive reproduces the historical final
  reference tables exactly (Roma 14W 7D 9L 63-38, 35 pts; Alessandria 12W 5D
  13L 44-48, 29 pts) and the Adamoli matchday-11 standings (Roma 16,
  Alessandria 10); asserted by regression tests.
- **Refined chronological sensitivity (1947-48 amendments vs the previous
  approved calendar, per team):** **16 fixtures change playing date** (32
  team-fixture slots, 18 teams affected); only **7 teams** have genuine
  fixture-ORDER changes (Genoa 7, Salernitana 7, Sampdoria 8, Alessandria 9,
  Vicenza 3, Bologna 2, Lucchese 2 fixtures change position) — the other 14
  date-affected teams keep every fixture's position, opponent, venue and
  result. Ordered opponent and home/away sequences change for the same 7 teams;
  the ordered W/D/L sequence changes for **5 teams** (Vicenza and Lucchese swap
  fixtures with identical outcomes); cumulative points after n differ for the
  same 5 (both conventions; max swing 2 pts under 2W+D, 3 under 3W+D). Final
  standings unchanged for all 21 teams.
- **Date-dependent analysis review (blanket claim withdrawn):** today no
  published analysis consumes the corrected archive (embedded data still carries
  the 85 unmodified baseline seasons), so nothing changes now. Inspection of the
  implementations shows `buildTable()` takes each club's first n fixtures in
  date-sorted array order — so once the corrected archive is integrated in M4,
  the 7 order-affected teams' first-n inputs, early-season artifacts, and any
  opponent-strength/schedule-gap measures reading the recovered seasons will
  change; documented for M4 in `docs/historical-data-audit-m3-proposals.json`
  (`dateDependentAnalysisReview`).
- **Date-verification coverage (does not overclaim):** only 1947-48 has
  per-fixture independent date verification (BDFutbol full calendar + RSSSF
  footnotes, with documented conflicts); all other seasons are verified at
  round level (RSSSF round headers) plus the specific approved re-datings.
  Recorded per season in `docs/historical-validation-m3.json` (`dateCoverage`).
- **Allowlist classification:** confirmed transcription errors (1934-35 r12
  "l2"; 1947-48 Lucchese −2; 1991-92 r14 6-for-16; 1952-53 r28 "Spai") vs
  historical administrative adjustments (1947-48 Napoli corruption case —
  tracked separately; standings derived from results are never altered) vs
  unresolved source conflicts on dates/orientations (recorded on the manifest
  entries). Each allowlist key is scoped to one season/round/exact printed
  string with a fixture-derived cross-check, so unrelated archive errors cannot
  hide behind it.
- Determinism, unique original-record matching, 85-identical-seasons and the
  global record-accounting identity (28,824 raw + 40 added = 28,516 included +
  348 intentionally excluded) all re-verified. Full Node and Python suites pass;
  manifest validation green; page-generation checks green (see the M3 addendum
  in `docs/historical-data-audit-m3-proposals.json`).

### M4 — Website integration, derived artifacts, statistical impact *(COMPLETED 2026-12-07)*

Completed per the project-owner authorization of 2026-12-07; full machine-readable
report: `docs/historical-data-audit-m4.json`; comparison artifacts in the
git-ignored `build/m4-baseline/` (pre-integration baseline: embedded data,
caches, checksums, coverage, statistical outputs; post-integration comparisons).

- **Integration (deterministic, idempotent):** new
  `scripts/integrate-history.cjs` embeds the corrected archive
  (`build/history/corrected.json`, reproducible via
  `node scripts/build-history.cjs --corrected`) into the authoritative
  `analysis.html` dataset — **95 season entries (94 completed + the live
  2026-27 snapshot), 29,024 fixtures (+2,504)**; recovered seasons carry the
  `engsoccerdata-corrected` source designation with full provenance (manifest
  reference, RSSSF and archive attributions); the exclusion register now lists
  only 1945-46. The Openfootball 2025-26 season, the 2026-27 snapshot and all
  87 pre-existing season objects are byte-identical. Re-run is a no-op.
  `calibrate-priors.cjs` (94 completed seasons) and `build-early-season.cjs`
  regenerated; all pages rebuilt via `build-pages.py` (no hand-edited HTML).
  Historical rebuilding stays fully separate from `update-embed.py`.
- **Current-season statistics preserved:** the 2026-27 prior, rolling prior
  settings and adjusted tables are byte-identical for every match count and
  schedule mode (no calibration row at y≥2012 changed).
- **Overview/Position impact (systematic):** 144-combination grid (matches ×
  schedule mode × era × league format). 79 combinations change; sample sizes
  grow as expected (all-formats m10: 87→95 seasons, 1,564→1,708
  club-observations; 18-club +12.5%; 20-club +20 observations; since-2004
  unchanged bit-for-bit). Largest mean shifts at m=38 (position 2 −0.63,
  position 5 −0.70, position 19/20 +0.58/+0.49 — the 20/21-club seasons'
  relegation slots). Tail shares: 549 cells compared, max share change 15.6pp
  (18-club filter at m=1, 9→10 seasons); typical change ≤1-3pp. 1947-48's 42
  giornate / 40 matches per team handled correctly (m=38/40 complete; m=41/42
  graceful "no comparison").
- **Historical Boundaries: EXACT regression.** Focus seasons identical (23),
  eligible reference seasons identical (22), and all **552/552** grid
  combinations (focus × 8 objectives incl. custom top-k × era starts) are
  field-for-field identical to both the live pre-integration computation and
  the preserved baseline artifact — as required, since no recovered season is
  eligible (20 clubs AND y≥1994).
- **Early-season & priors:** the early-season record cohort (2004+, 20 clubs)
  does not include any recovered season; 19/22 records byte-identical, 3
  (2004-06) change numerically by ≤0.047 pts because 2001-02 enters their
  5-year newcomer-sampling window; fingerprints updated. Prior calibration
  cache: +8 rows, 34 rows changed (prior sourceYear changes: 1935→1934,
  1948→1947, 1953→1952; config selection changes 1935, 1939-42); season priors
  numerically changed for 37 of 86 completed seasons (max mean delta 1.62 at
  1948-49), unchanged for 49. No methodology, specification or eligibility
  rule modified.
- **Schedule-model compatibility:** the comparison cohort (2004-2025, 20
  clubs) is unchanged as a set, but the archived comparison reports are now
  computed from stale prior inputs (2004-06 newcomer sampling via 2001-02).
  Files untouched; regeneration requires approval
  (`scheduleModelCompatibility.needsRegenerationInFutureTask`). The test now
  guards the unchanged source fingerprints and documents the stale data hash.
- **Updater compatibility:** isolated no-op update test over all five
  data-bearing pages: history untouched byte-for-byte, only the y=2026 object
  and retrieved date rewritten, pre-existing snapshot reproduced exactly.
- **Regression battery:** Node **139/139**, Python OK, baseline `--verify`
  IDENTICAL (seasons + corrected exclusion register), corrected rebuild
  deterministic (sha256 `1c6ac671…`), manifest OK (255/215/237/40), RSSSF
  validator 2,504/2,504, `build-pages.py --check` exit 0, page checks 29/29
  (EN+IT, incl. 1934/1947/2001 selectors and renders), raw CSV and manifest
  sha-verified unchanged.

### M5 — Bilingual documentation and regression/browser validation *(completed 2026-12-07)*

Executed after the user-approved M4 follow-ups (extended impact grid with the
21-club filter, m=39/40 and mode 2 — 120 combos, `numericChange` 0; complete
Historical Boundaries engine regression — 2,760/2,760 exact incl. all five UI
rolling windows and custom k=1..19, CSV byte-identical; current-season benchmark
clarification incl. the 549-cell denominator (549 = the entire comparison set);
early-season quantity identification (mode-2 adjusted points / prior means);
changed-snapshot updater test — allPass; test-change review).

Completed:
- Data page (EN+IT): new "Historical archive recovery" section — coverage,
  recovery, corrected-vs-additional fixtures, provenance designations,
  RSSSF attribution, date uncertainty, scoring conventions, repository links;
  1943-44/1944-45 wartime absences distinguished from the official multi-stage
  1945-46 championship (excluded for format incompatibility, never "missing").
- Methodology (EN+IT): new "Historical archive" section incl. the
  reconstructed-vs-official standings caveat (administrative adjustments,
  era tie-breaking).
- README: "Historical archive rebuilding" workflow with the exact 11-step
  command sequence, separate from the current-season updater.
- 1945-46 exclusion-register wording corrected in the archive
  ("official multi-stage championship (grouped rounds)…") and rebuilt; corrected
  rebuild deterministic (1a8b2f76…).
- Analysis "League format" filter extended with a 21-clubs option (EN+IT).
- Real-browser validation: headless Chrome, 48 runs (6 pages x EN/IT x
  light/dark x desktop/mobile), 0 fatals, 0 overflow, 0 untranslated
  `data-i18n` elements; screenshots in `build/m5-checks/browser/`.
- Final battery: Node 139/139, Python OK, baseline --verify IDENTICAL,
  corrected rebuild deterministic, manifest validated, RSSSF 2,504/2,504,
  integration idempotent, Boundaries 2,760/2,760 exact, fingerprints stable,
  pages --check exit 0, pinned raw CSV sha unchanged.
- Supplementary numerical benchmarks (Dot's independent RSSSF reconstruction
  of 1947-48): Torino 61/88, 63/91, 65/94 and 21-club aggregates
  796/1097, 818/1129, 840/1160 at n=38/39/40, plus the 420/320/100/840/1160
  accounting — reproduced exactly by the corrected archive and engine in both
  scoring conventions; Torino completed its 40 matches on 1948-06-27, before
  every other club (final date 1948-07-04), confirming the engine's
  matches-actually-played semantics. Verified in the real browser (EN+IT,
  schedule adjustment disabled, n=41/42 graceful, matches-per-club wording,
  all 21 clubs at n=40). 4 permanent regression tests added
  (tests/corrected-history.test.cjs); full Node suite now 143/143.
- Report: `docs/historical-data-audit-m5.json`; artifacts under
  `build/m5-checks/` (git-ignored).

Remaining: schedule-model comparison regeneration (separate approval); commits
and deployment (M7, explicit approval).

### M6 — Independent review and corrective-action phase *(corrective actions complete 2026-12-08; independent final verification APPROVED 2026-12-10)*

The independent review of M0–M5 was received (findings H1, H2, H3, M1, M2, M3,
M4 and items 3, 8, 9, 10, 11, confirmed by addendum S1/S2). The authorized
corrective-action phase is COMPLETE — all findings resolved and re-validated:

- H2: integration gates derived from validated inputs (no snapshot constants);
  6 integration-robustness tests.
- H3: six reproducible drivers under `scripts/` (boundaries regression
  2,760/2,760 + 115 CSV constructions; impact grids with non-exclusive
  classifications and direct shared-observation verification; priors/early-season;
  1947-48 benchmarks; updater changed-snapshot; browser matrix), each recording
  input checksums, config, counts, discrepancies and `liveFetching: false`,
  reconstructing the pre-integration state from pinned commit `0db670d`.
- M1: `build-history.cjs --verify` restructured into checks A/B/C against the
  immutable pinned reference `tests/fixtures/original-baseline-reference.json`.
- M4: correction id `SCORE-1934-001`; manifest regenerated
  (sha256 `4c1a425e…`); only ids/source dates changed — archive content and
  statistical outputs verified unchanged.
- H1/M2/M3/M5-report corrections: 2001-02 correctly excluded from the Boundaries
  focus (harness bug documented and fixed in the committed
  `scripts/browser-validate.cjs`); embedded snapshot (128 matches / 29,024
  fixtures / retrieved 2026-12-01) distinguished from live-refreshed browser
  state (138 / 29,034 / retrieved 2026-12-06); 86 pre-integration vs 94
  post-integration completed seasons; the M3 'untranslated' element shown to be
  a transient single-instant harness reading (sampling counter: 24/24 runs max 0).
- Items 3/8/9: non-exclusive impact classification (modes 0/1 shared observations
  identical; mode-2 shifts attributed to prior recalibration); schedule-model
  remaining-work note; README `--baseline` removed, PLAN counts corrected
  (174 date-only re-dates for 1947-48), check-corrections output clarified,
  Adamoli/Almanacco retrieval dates corrected (2026-12-07), 1943-44/1944-45
  documented as absences of the standard Serie A championship (1945-46 official
  multi-stage wording retained).
- Item 10 full battery: Node 154/154, Python OK, A/B/C verify OK, corrected
  rebuild deterministic (`1a8b2f76…`, build/history/corrected.json), manifest validated, RSSSF 2,504/2,504,
  integration idempotent, Boundaries 2,760/2,760, browser 24/24, fingerprints
  stable, pages --check exit 0, raw CSV pinned and untracked, snapshot preserved.

Report: `docs/historical-data-audit-m6-fixes.json`; artifacts under
`build/m6-fixes/` (git-ignored). The original M6 review and corrective-action
report remain identifiable as historical records.

**Independent final M6 verification (2026-12-10): APPROVED.** The reviewer
confirmed the historical archive, statistical methodology, integration,
numerical results and automated tests are sound; no deployment blockers remain.
Six residual findings (A–F) were assigned to M7 and resolved — see
`docs/historical-data-audit-m7-final.json`.

### M7 — Final minor corrections, historical-audit commit, push and deployment *(executed 2026-12-10)*

Findings A–F resolved (details and evidence in
`docs/historical-data-audit-m7-final.json`):

- A: `scripts/browser-validate.cjs` rewritten against the real Boundaries
  implementation (#season/#team/#objective/#k/#window + #chart/#status/
  #boundaries-empty/#summary-rows/#export); missing expected elements fail the
  run; explicit assertion evidence recorded (9 assertion names, 20 render
  checks per boundaries run). The M6 report's unsupported browser-assertion
  claims corrected in place.
- B: corrected-archive checksum references fixed — the true checksum of
  `build/history/corrected.json` is `1a8b2f76…` (identical to M5); the
  erroneous `e9fee3c3…` was the ORIGINAL baseline output; archive unchanged.
- C: live feed blocked deterministically (`--host-resolver-rules=MAP *
  ~NOTFOUND`), effectiveness verified per run (8-sample DATA stability +
  recorded saved-snapshot fallback status); fixed-input validation only;
  production live-update behaviour untouched.
- D: `regress-1947-benchmarks.cjs` / `test-updater-changed-snapshot.cjs` made
  repository-relative; verified from an isolated temporary checkout.
- E: M4 report pointer enumerating all superseded M4-era claims.
- F: full 48-configuration matrix (6 pages × EN/IT × light/dark ×
  desktop/mobile) with page-specific dataset scopes — **48/48, 0 failures**.

Final battery: Node 154/154, Python OK, A/B/C verify OK, corrected rebuild
deterministic (`1a8b2f76…`), manifest validated (`4c1a425e…`; 255/215/237/40),
RSSSF 2,504/2,504 (fixture results), integration idempotent with the embedded
snapshot preserved, Boundaries 2,760/2,760 + 115 CSV constructions, impact
grids and priors/early-season reproduce M4/M5, 1947-48 benchmarks reproduced,
updater changed-snapshot pass, 48/48 browser, pages `--check` exit 0.

Historical uncertainties remain documented: not every historical playing date
has been independently established — fixture-RESULT agreement (2,504/2,504)
and DATE-verification coverage are distinct, narrower claims (see the M7 report
`historicalUncertainties` and the manifest's recorded date uncertainties).

The historical-audit commit was created with explicit file staging (schedule-model
work, PLAN.md, the raw CSV and everything under `build/` excluded), validated in
an isolated copy, pushed normally to `main`, and the GitHub Pages deployment was
verified. See `docs/historical-data-audit-m7-final.json` for the commit hash,
file list, push result and deployment verification.

## Constraints

- Preserve the deployed Historical Boundaries feature and all existing
  functionality; never weaken validation to admit a season.
- Preserve all pre-existing uncommitted work (README changes, `PLAN.md`,
  schedule-model comparison files).
- No new dependencies; no invented, interpolated or silently imputed results;
  no commit, push or deploy without explicit approval.
- Stop for review after every milestone.

## Evidence register (summary)

Full details, URLs and retrieval dates: `docs/historical-data-audit-m0.json`
(evidence items now include the resolved decisions) and the 33-entry source
registry inside `data/history-corrections.json`. Primary sources:
engsoccerdata `data-raw/italy.csv` (blob `37e5b702…`),
RSSSF `https://www.rsssf.org/tablesi/italNN.html`, Transfermarkt
`https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/YYYY`,
Wikipedia season articles (results grids, CC BY‑SA), club archives (inter.it,
inter-calcio.it, Fondazione Genoa), BDFutbol, FBref, storiadelcagliari.it,
solosalerno.it, salernitananews.it. Inaccessible to automated retrieval
(recorded, and where relevant externally corroborated (project-owner supplied), not independently retrieved by the implementing agent): worldfootball.net
(403), footballdatabase.eu (timeout), weltfussball.de (403), FBref (403),
inter.it match centres (JS-rendered), Fondazione Genoa PDF (403).

