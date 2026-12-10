#!/usr/bin/env node
// Reproducible Historical Boundaries engine regression (H3). Compares the
// pre-integration engine state against the current one over every combination
// the interface can produce:
//   - all eligible focus seasons (23: 2004-05 .. 2026-27)
//   - the five predefined objectives + custom top-k 1..N-1 (19 values)
//   - the five historical-period options (all, previous 5/10/15/20 seasons)
// = 23 x 24 x 5 = 2,760 engine-level comparisons.
//
// The "before" side comes from the pinned pre-audit commit (default 0db670d)
// via git show; the "after" side is the working tree. No network access.
//
// Usage: node scripts/regress-boundaries.cjs [--baseline-ref 0db670d] [--out build/m6-fixes]
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, sha256, sourceFile, extractEmbedded, loadEngine } =
  require('./regression-common.cjs');

const args = process.argv.slice(2);
const get = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const baselineRef = get('--baseline-ref', '0db670d');
const outDir = path.join(ROOT, get('--out', 'build/m6-fixes'));
fs.mkdirSync(outDir, { recursive: true });

const boundariesMath = fs.readFileSync(path.join(ROOT, 'src', 'boundaries-math.js'), 'utf8');
const common = sourceFile(baselineRef, 'src/common.js');
const prior = sourceFile(baselineRef, 'src/prior-calibration.js');
const beforeData = extractEmbedded(sourceFile(baselineRef, 'overview.html'));
const afterData = extractEmbedded(sourceFile('worktree', 'analysis.html'));
const beforeApi = loadEngine(beforeData, { common, prior, schedule: '',
  extra: [boundariesMath],
  apiNames: ['buildTable', 'isEligibleSeason', 'isEligibleReferenceSeason',
    'historicalBoundaries', 'seasonTrajectories', 'classifyPoints'] });
const afterApi = loadEngine(afterData, { common: sourceFile('worktree', 'src/common.js'),
  prior: sourceFile('worktree', 'src/prior-calibration.js'), schedule: '',
  extra: [boundariesMath],
  apiNames: ['buildTable', 'isEligibleSeason', 'isEligibleReferenceSeason',
    'historicalBoundaries', 'seasonTrajectories', 'classifyPoints'] });

// Eligibility census (documents that the recovered seasons and 2001-02 are
// ineligible as focus seasons: 2001-02 has 18 clubs; the recovered seasons
// have 16/20/21/18 clubs and/or predate 1994; 1946-47 is 20 clubs but
// pre-1994).
const eligibility = { focusEligibleYears: afterData.seasons
  .filter((s) => afterApi.isEligibleSeason(s)).map((s) => s.y),
  recoveredYears: [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001],
  recoveredIneligible: [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001]
    .every((y) => !afterApi.isEligibleSeason(afterData.seasons.find((s) => s.y === y))),
  year2001Ineligible: !afterApi.isEligibleSeason(afterData.seasons.find((s) => s.y === 2001)),
  referenceEligibleYears: afterData.seasons
    .filter((s) => afterApi.isEligibleReferenceSeason(s)).map((s) => s.y) };

const objectives = ['championship', 'top-4', 'top-5', 'top-6', 'avoid-relegation'];
const windows = [0, 5, 10, 15, 20];
const focusYears = eligibility.focusEligibleYears;

function snapshot(api, seasons, fy, objective, k, windowSeasons) {
  const es = windowSeasons === 0 ? 0 : fy - windowSeasons;
  const r = api.historicalBoundaries(seasons, fy, objective, k, es);
  return sha256({
    sampleSize: r.boundaries.sampleSize, seasonCount: r.boundaries.seasonCount,
    maxPlayed: r.boundaries.maxPlayed,
    rows: r.boundaries.rows.map((row) => ({
      m: row.m, eligible: row.eligible, successes: row.successes, failures: row.failures,
      lower: row.lower && { value: row.lower.value, raw: row.lower.raw,
        unattainable: row.lower.unattainable, determinants: row.lower.determinants },
      upper: row.upper && { value: row.upper.value, raw: row.upper.raw,
        unattainable: row.upper.unattainable, determinants: row.upper.determinants },
    })),
  });
}

// Engine-level CSV row construction (mirrors src/boundaries.js exportBoundaries)
function csvRows(api, seasons, fy, objective, team, w) {
  const r = api.historicalBoundaries(seasons, fy, objective, null, w === 0 ? 0 : fy - w);
  const trajectory = api.seasonTrajectories(seasons.find((s) => s.y === fy))
    .find((t) => t.team === team);
  const det = (b) => b ? b.determinants.map((e) => `${e.team} ${e.year}`).join('; ') : '';
  const rows = [];
  for (const row of r.boundaries.rows) {
    const points = trajectory ? trajectory.trajectory[row.m - 1] : undefined;
    rows.push([fy, team, objective, '', w, row.m, points ?? '',
      row.lower ? row.lower.value : '', row.lower ? row.lower.raw : '', det(row.lower),
      row.upper ? row.upper.value : '', row.upper ? row.upper.raw : '', det(row.upper),
      row.eligible, row.successes, row.failures,
      points === undefined ? '' : api.classifyPoints(points, row)]);
  }
  return JSON.stringify(rows);
}

const mismatchDetails = [];
let mismatches = 0;
let csvChecked = 0, csvIdentical = 0;
for (const fy of focusYears) {
  const n = afterData.seasons.find((s) => s.y === fy).teams.length;
  const ks = [...objectives.map((o) => [o, null]),
    ...Array.from({ length: n - 1 }, (_, i) => ['custom', i + 1])];
  for (const [objective, k] of ks) for (const w of windows) {
    const a = snapshot(beforeApi, beforeData.seasons, fy, objective, k, w);
    const b = snapshot(afterApi, afterData.seasons, fy, objective, k, w);
    if (a !== b) {
      mismatches++;
      if (mismatchDetails.length < 20) mismatchDetails.push({ fy, objective, k, w, before: a, after: b });
    }
    // representative CSV equality checks (one per focus season, window=all)
    if (w === 0 && k === null) {
      csvChecked++;
      const team = afterData.seasons.find((s) => s.y === fy).teams[0];
      if (csvRows(beforeApi, beforeData.seasons, fy, objective, team, w) ===
          csvRows(afterApi, afterData.seasons, fy, objective, team, w)) csvIdentical++;
    }
  }
}

const summary = {
  driver: 'scripts/regress-boundaries.cjs',
  baselineRef, liveFetching: 'disabled (git show + local files only)',
  inputs: {
    before: { ref: baselineRef, seasons: beforeData.seasons.length,
      fixtures: beforeData.seasons.reduce((t, s) => t + s.matches.length, 0),
      datasetSha256: sha256(beforeData.seasons),
      priorCacheSha256: sha256(prior) },
    after: { seasons: afterData.seasons.length,
      fixtures: afterData.seasons.reduce((t, s) => t + s.matches.length, 0),
      datasetSha256: sha256(afterData.seasons),
      priorCacheSha256: sha256(sourceFile('worktree', 'src/prior-calibration.js')) },
    datasetsDistinct: sha256(beforeData.seasons) !== sha256(afterData.seasons),
  },
  eligibility,
  combosTotal: focusYears.length * 24 * windows.length,
  mismatches, mismatchDetails,
  csvChecks: { checked: csvChecked, identical: csvIdentical },
};
fs.writeFileSync(path.join(outDir, 'boundaries-regression.json'),
  JSON.stringify(summary, null, 1));
console.log(JSON.stringify({ combos: summary.combosTotal, mismatches,
  csvChecks: summary.csvChecks, datasetsDistinct: summary.inputs.datasetsDistinct,
  focusEligible: eligibility.focusEligibleYears.length,
  recoveredIneligible: eligibility.recoveredIneligible,
  year2001Ineligible: eligibility.year2001Ineligible }, null, 1));
if (mismatches) process.exit(1);