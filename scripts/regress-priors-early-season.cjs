#!/usr/bin/env node
// Reproducible prior-calibration and early-season comparison (H3). Compares
// the pre-integration artifacts (pinned pre-audit commit, default 0db670d)
// with the working tree:
//   - src/prior-calibration.js: per-season prior rows (means/precisions)
//   - src/early-season-data.js: early-season records (per-matchday snapshots:
//     raw and pre-match schedule-adjusted points, ranks)
// No network access.
//
// Usage: node scripts/regress-priors-early-season.cjs [--baseline-ref 0db670d] [--out build/m6-fixes]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ROOT, sha256, sourceFile, extractEmbedded } = require('./regression-common.cjs');

const args = process.argv.slice(2);
const get = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const baselineRef = get('--baseline-ref', '0db670d');
const outDir = path.join(ROOT, get('--out', 'build/m6-fixes'));
fs.mkdirSync(outDir, { recursive: true });

const beforeData = extractEmbedded(sourceFile(baselineRef, 'overview.html'));
const afterData = extractEmbedded(sourceFile('worktree', 'analysis.html'));
const beforePrior = sourceFile(baselineRef, 'src/prior-calibration.js');
const afterPrior = sourceFile('worktree', 'src/prior-calibration.js');
const beforeEarly = sourceFile(baselineRef, 'src/early-season-data.js');
const afterEarly = sourceFile('worktree', 'src/early-season-data.js');

function runWith(priorCode, dataObj, apiNames) {
  const sb = { console: { log() {} }, Math, JSON, Number, Array, Object, Set, Map, Date,
    String, WeakMap, isNaN, isFinite, parseInt, parseFloat, Infinity, NaN, undefined,
    document: { getElementById: () => ({ textContent: JSON.stringify(dataObj), value: '0', innerHTML: '' }) } };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext([sourceFile('worktree', 'src/common.js'), priorCode,
    sourceFile('worktree', 'src/schedule.js')].join('\n') +
    `\nthis.__api = { ${apiNames.join(', ')} };`, sb);
  return sb.__api;
}

const seasonPriorB = runWith(beforePrior, beforeData, ['seasonPrior']).seasonPrior;
const seasonPriorA = runWith(afterPrior, afterData, ['seasonPrior']).seasonPrior;

// ---- prior calibration comparison ----
const priorRows = { seasonsCompared: 0, rowsChanged: 0, maxAbsMeanDelta: 0,
  maxAbsPrecisionDelta: 0, changedSeasons: [], examples: [] };
for (const s of afterData.seasons.filter((x) => x.y < 2026)) {
  const old = beforeData.seasons.find((x) => x.y === s.y);
  if (!old) continue;
  const pb = seasonPriorB(old, beforeData.seasons);
  const pa = seasonPriorA(s, afterData.seasons);
  priorRows.seasonsCompared++;
  const meansDelta = Math.max(...pa.means.map((m, i) => Math.abs(m - (pb.means[i] ?? m))));
  const precDelta = Math.max(...pa.precisions.map((p, i) => Math.abs(p - (pb.precisions[i] ?? p))));
  if (meansDelta > 1e-12 || precDelta > 1e-12) {
    priorRows.rowsChanged++;
    priorRows.changedSeasons.push(s.y);
    if (meansDelta > priorRows.maxAbsMeanDelta) {
      priorRows.maxAbsMeanDelta = meansDelta;
      const i = pa.means.findIndex((m, j) => Math.abs(m - (pb.means[j] ?? m)) === meansDelta);
      priorRows.examples = [{ season: s.y, team: s.teams[i],
        meanBefore: +((pb.means[i] ?? 0)).toFixed(6), meanAfter: +pa.means[i].toFixed(6) }];
    }
    priorRows.maxAbsPrecisionDelta = Math.max(priorRows.maxAbsPrecisionDelta, precDelta);
  }
}

// ---- early-season records comparison ----
const earlyPackB = runWith(beforeEarly, beforeData, ['EARLY_SEASON_DATA']).EARLY_SEASON_DATA;
const earlyPackA = runWith(afterEarly, afterData, ['EARLY_SEASON_DATA']).EARLY_SEASON_DATA;
const earlyB = earlyPackB.seasons, earlyA = earlyPackA.seasons;
const early = { seasonsBefore: earlyB.length, seasonsAfter: earlyA.length,
  addedSeasons: earlyA.filter((r) => !earlyB.some((x) => x.year === r.year)).map((r) => r.year),
  recordsCompared: 0, recordsIdentical: 0, changedSeasons: [], maxAbsDelta: 0,
  changedCellsBySeason: {}, largest: [] };
for (const rb of earlyB) {
  const ra = earlyA.find((x) => x.year === rb.year);
  if (!ra) continue;
  early.recordsCompared++;
  if (JSON.stringify(rb) === JSON.stringify(ra)) { early.recordsIdentical++; continue; }
  early.changedSeasons.push(rb.year);
  let cells = 0;
  for (let m = 0; m < Math.min(rb.snapshots.length, ra.snapshots.length); m++) {
    for (let i = 0; i < rb.teams.length; i++) {
      const d = Math.abs(ra.snapshots[m].adjusted[i] - rb.snapshots[m].adjusted[i]);
      if (d > 1e-9) {
        cells++;
        if (d > early.maxAbsDelta) {
          early.maxAbsDelta = d;
          early.largest = [{ season: rb.year, matchday: m + 1, team: ra.teams[i],
            raw: ra.snapshots[m].raw[i], adjustedBefore: +rb.snapshots[m].adjusted[i].toFixed(4),
            adjustedAfter: +ra.snapshots[m].adjusted[i].toFixed(4), delta: +d.toFixed(4) }];
        }
      }
    }
  }
  early.changedCellsBySeason[rb.year] = cells;
}

const summary = {
  driver: 'scripts/regress-priors-early-season.cjs',
  baselineRef, liveFetching: 'disabled (git show + local files only)',
  inputs: {
    before: { ref: baselineRef, priorCacheSha256: sha256(beforePrior),
      earlySeasonSha256: sha256(beforeEarly), datasetSha256: sha256(beforeData.seasons) },
    after: { priorCacheSha256: sha256(afterPrior), earlySeasonSha256: sha256(afterEarly),
      datasetSha256: sha256(afterData.seasons) },
    datasetsDistinct: sha256(beforeData.seasons) !== sha256(afterData.seasons),
    fingerprints: { earlySeason: { before: { modelSha256: earlyPackB.modelSha256,
      dataSha256: earlyPackB.dataSha256, mathSha256: earlyPackB.mathSha256,
      canonicalSha256: earlyPackB.canonicalSha256, tableSha256: earlyPackB.tableSha256 },
      after: { modelSha256: earlyPackA.modelSha256, dataSha256: earlyPackA.dataSha256,
      mathSha256: earlyPackA.mathSha256, canonicalSha256: earlyPackA.canonicalSha256,
      tableSha256: earlyPackA.tableSha256 } } },
  },
  priorCalibration: priorRows,
  earlySeason: early,
};
fs.writeFileSync(path.join(outDir, 'priors-early-season.json'),
  JSON.stringify(summary, null, 1));
console.log(JSON.stringify({
  prior: { seasonsCompared: priorRows.seasonsCompared, rowsChanged: priorRows.rowsChanged,
    maxAbsMeanDelta: +priorRows.maxAbsMeanDelta.toFixed(6),
    maxAbsPrecisionDelta: +priorRows.maxAbsPrecisionDelta.toFixed(6),
    changedSeasons: priorRows.changedSeasons },
  early: { seasonsBefore: early.seasonsBefore, seasonsAfter: early.seasonsAfter,
    addedSeasons: early.addedSeasons, recordsCompared: early.recordsCompared,
    recordsIdentical: early.recordsIdentical, changedSeasons: early.changedSeasons,
    changedCellsBySeason: early.changedCellsBySeason,
    maxAbsDelta: +early.maxAbsDelta.toFixed(4), largest: early.largest },
  datasetsDistinct: summary.inputs.datasetsDistinct }, null, 1));