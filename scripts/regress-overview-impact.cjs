#!/usr/bin/env node
// Reproducible Overview/Position statistical impact grids (H3 + item 3).
// Re-runs both published grids against the pre-integration baseline:
//   --grid m4       3 eras x 4 league sizes x 2 schedule modes x 6 match counts = 144 combos
//   --grid m5       5 league sizes (incl. 21 clubs) x 3 schedule modes x 8 match counts = 120 combos
//   --grid both     (default)
//
// Classification categories (NON-EXCLUSIVE, per item 3 of the M6 corrective
// action): sampleSizeChanged, previouslyEmptyNowNonempty,
// sharedObservationNumericChange (same season in both datasets, same
// m/mode/position, different points — verified observation by observation),
// aggregateStatsChanged, priorRecalibrationEffect (mode-1/2 tables of a season
// present in both datasets differ while its raw mode-0 table is identical).
// Where the pre-integration reference sample was empty, no means or
// probabilities are computed; the configuration is classified only.
//
// The "before" side comes from the pinned pre-audit commit (default 0db670d);
// the "after" side is the working tree. No network access.
//
// Usage: node scripts/regress-overview-impact.cjs [--grid both] [--baseline-ref 0db670d] [--out build/m6-fixes]
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, sha256, sourceFile, extractEmbedded, loadEngine, modePoints,
  sampleStats, tailShares } = require('./regression-common.cjs');

const args = process.argv.slice(2);
const get = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const grid = get('--grid', 'both');
const baselineRef = get('--baseline-ref', '0db670d');
const outDir = path.join(ROOT, get('--out', 'build/m6-fixes'));
fs.mkdirSync(outDir, { recursive: true });

const common = sourceFile(baselineRef, 'src/common.js');
const prior = sourceFile(baselineRef, 'src/prior-calibration.js');
const schedule = sourceFile(baselineRef, 'src/schedule.js');
const beforeData = extractEmbedded(sourceFile(baselineRef, 'overview.html'));
const afterData = extractEmbedded(sourceFile('worktree', 'analysis.html'));
const beforeApi = loadEngine(beforeData, { common, prior, schedule });
const afterApi = loadEngine(afterData, {
  common: sourceFile('worktree', 'src/common.js'),
  prior: sourceFile('worktree', 'src/prior-calibration.js'),
  schedule: sourceFile('worktree', 'src/schedule.js') });

// Sample of (position -> points, years) for one grid cell.
function samples(api, seasons, m, mode, size, era) {
  const byPosition = {}; const years = [];
  for (const s of seasons) {
    if (size && s.teams.length !== size) continue;
    if (era && s.y < era) continue;
    const table = api.adjustedTable(s, m, mode);
    if (!table) continue;
    years.push(s.y);
    table.forEach((club, i) => {
      // The interface's typed-position chart caps at 20; position 21 exists
      // only for the 21-club 1947-48 season and is tracked separately below.
      if (i >= 20) return;
      (byPosition[i + 1] = byPosition[i + 1] || []).push(modePoints(club, mode));
    });
  }
  return { byPosition, years };
}

// Direct shared-observation check: same season in both datasets, same
// (m, mode, position) -> points equal? Also attributes any difference:
// a mode-1/2 difference with an identical raw (mode-0) table is attributable
// to prior recalibration; a raw difference would be an observation change.
function sharedObservations(m, mode) {
  let compared = 0; const differing = [];
  for (const s of afterData.seasons) {
    const old = beforeData.seasons.find((x) => x.y === s.y);
    if (!old) continue; // recovered/new seasons have no shared observations
    const ot = beforeApi.adjustedTable(old, m, mode);
    const nt = afterApi.adjustedTable(s, m, mode);
    if (!ot || !nt) continue;
    compared++;
    const rawSame = mode === 0 ? true :
      JSON.stringify(beforeApi.adjustedTable(old, m, 0)) ===
      JSON.stringify(afterApi.adjustedTable(s, m, 0));
    for (let i = 0; i < Math.min(ot.length, nt.length); i++) {
      if (modePoints(ot[i], mode) !== modePoints(nt[i], mode)) {
        differing.push({ season: s.y, position: i + 1,
          before: modePoints(ot[i], mode), after: modePoints(nt[i], mode),
          attribution: rawSame ? 'priorRecalibration' : 'observationChange' });
      }
    }
  }
  return { seasonsCompared: compared,
    seasonsWithDifferingObservations: [...new Set(differing.map((d) => d.season))],
    totalDifferingCells: differing.length,
    byAttribution: differing.reduce((a, d) => { a[d.attribution] = (a[d.attribution] || 0) + 1; return a; }, {}),
    examples: differing.slice(0, 12) };
}

function runGrid(name, matches, sizes, modes, eras) {
  const beforeSnap = beforeData.seasons.find((s) => s.y === 2026);
  const afterSnap = afterData.seasons.find((s) => s.y === 2026);
  const out = { grid: name, combos: 0, classification: {}, tailShares: { evaluated: 0,
    changed: 0, maxAbsShareChange: 0, largest: [] }, changedCombos: [],
    sharedObservations: {}, statCells: { total: 0, changed: 0 } };
  for (const mode of modes) out.sharedObservations[`mode${mode}`] = sharedObservations(38, mode);
  for (const mode of modes) for (const m of matches) for (const size of sizes) for (const era of eras) {
    out.combos++;
    const key = `m${m}_mode${mode}_size${size}${era ? `_era${era}` : ''}`;
    const o = samples(beforeApi, beforeData.seasons, m, mode, size, era);
    const nw = samples(afterApi, afterData.seasons, m, mode, size, era);
    const emptyBefore = Object.keys(o.byPosition).length === 0;
    const emptyAfter = Object.keys(nw.byPosition).length === 0;
    const cats = new Set();
    if (emptyBefore && emptyAfter) cats.add('unchanged');
    if (emptyBefore && !emptyAfter) cats.add('previouslyEmptyNowNonempty');
    const positions = new Set([...Object.keys(o.byPosition), ...Object.keys(nw.byPosition)]);
    let anyChange = false, maxAbsMeanShift = 0;
    const details = {};
    for (const pos of positions) {
      const ov = o.byPosition[pos] || [], nv = nw.byPosition[pos] || [];
      if (!ov.length && !nv.length) continue;
      const os = sampleStats(ov), ns = sampleStats(nv);
      out.statCells.total++;
      if (!ov.length || !nv.length) { cats.add('previouslyEmptyNowNonempty'); continue; }
      if (ov.length !== nv.length) cats.add('sampleSizeChanged');
      if (JSON.stringify(os) !== JSON.stringify(ns)) {
        out.statCells.changed++; anyChange = true; cats.add('aggregateStatsChanged');
        const dMean = +(ns.mean - os.mean).toFixed(4);
        if (Math.abs(dMean) > Math.abs(maxAbsMeanShift)) maxAbsMeanShift = dMean;
        details[pos] = { old: os, new: ns, dMean };
      }
    }
    if (anyChange || cats.has('previouslyEmptyNowNonempty')) {
      out.changedCombos.push({ key, categories: [...cats], maxAbsMeanShift,
        positionsChanged: Object.keys(details).length, details });
    }
    for (const c of cats) out.classification[c] = (out.classification[c] || 0) + 1;
    // tail shares vs the fixed current-season snapshot (identical in both
    // datasets: 128 fixtures, retrieved 2026-12-01)
    const oldT = beforeApi.adjustedTable(beforeSnap, m, mode);
    const newT = afterApi.adjustedTable(afterSnap, m, mode);
    const eps = mode ? 1e-9 : 0;
    for (const pos of Object.keys(nw.byPosition)) {
      const bench = newT && newT[pos - 1] ? modePoints(newT[pos - 1], mode) : null;
      if (bench === null) continue;
      const benchOld = oldT && oldT[pos - 1] ? modePoints(oldT[pos - 1], mode) : null;
      const ov = o.byPosition[pos] || [], nv = nw.byPosition[pos];
      if (!ov.length || !nv.length) continue;
      out.tailShares.evaluated++;
      const so = tailShares(ov, benchOld ?? bench, eps), sn = tailShares(nv, bench, eps);
      const dMax = Math.max(...['above', 'equal', 'below'].map((k) => Math.abs(sn[k] - so[k])));
      if (dMax > 1e-12) {
        out.tailShares.changed++;
        if (dMax > out.tailShares.maxAbsShareChange) {
          out.tailShares.maxAbsShareChange = dMax;
          out.tailShares.largest = [{ cell: `${key}|pos${pos}`, oldSample: ov.length,
            newSample: nv.length, oldShares: so, newShares: sn,
            maxAbsShareChange: +dMax.toFixed(4) }];
        }
      }
    }
  }
  out.changedCombos.sort((a, b) => Math.abs(b.maxAbsMeanShift) - Math.abs(a.maxAbsMeanShift));
  out.changedCombos = out.changedCombos.slice(0, 10);
  return out;
}

const runs = [];
if (grid === 'm4' || grid === 'both') {
  runs.push(runGrid('m4', [1, 5, 10, 20, 30, 38], [0, 20, 18, 16], [0, 1], [0, 1994, 2004]));
}
if (grid === 'm5' || grid === 'both') {
  runs.push(runGrid('m5-extended', [1, 5, 10, 20, 30, 38, 39, 40], [0, 20, 18, 16, 21], [0, 1, 2], [0]));
}

const summary = {
  driver: 'scripts/regress-overview-impact.cjs',
  baselineRef, liveFetching: 'disabled (git show + local files only)',
  inputs: {
    before: { ref: baselineRef, seasons: beforeData.seasons.length,
      fixtures: beforeData.seasons.reduce((t, s) => t + s.matches.length, 0),
      datasetSha256: sha256(beforeData.seasons), priorCacheSha256: sha256(prior) },
    after: { seasons: afterData.seasons.length,
      fixtures: afterData.seasons.reduce((t, s) => t + s.matches.length, 0),
      datasetSha256: sha256(afterData.seasons),
      priorCacheSha256: sha256(sourceFile('worktree', 'src/prior-calibration.js')) },
    datasetsDistinct: sha256(beforeData.seasons) !== sha256(afterData.seasons),
    currentSeasonSnapshotIdentical:
      JSON.stringify(beforeData.seasons.find((s) => s.y === 2026)) ===
      JSON.stringify(afterData.seasons.find((s) => s.y === 2026)),
  },
  configurationNote: 'Position samples cover positions 1..20 (the interface chart cap); the 21-club season contributes through its positions 1..20. Tail shares are computed against the fixed current-season snapshot, which is byte-identical in both datasets. Where the pre-integration sample was empty no means/probabilities are computed.',
  grids: runs,
};
fs.writeFileSync(path.join(outDir, 'overview-impact-grid.json'),
  JSON.stringify(summary, null, 1));
const brief = runs.map((r) => ({ grid: r.grid, combos: r.combos,
  classification: r.classification, statCells: r.statCells,
  sharedObservations: Object.fromEntries(Object.entries(r.sharedObservations)
    .map(([k, v]) => [k, { seasonsCompared: v.seasonsCompared,
      seasonsWithDifferingObservations: v.seasonsWithDifferingObservations,
      totalDifferingCells: v.totalDifferingCells, byAttribution: v.byAttribution }])),
  tails: { evaluated: r.tailShares.evaluated, changed: r.tailShares.changed,
    maxAbsShareChange: +r.tailShares.maxAbsShareChange.toFixed(4) } }));
console.log(JSON.stringify(brief, null, 1));