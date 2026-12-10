#!/usr/bin/env node
// Milestone 1 validator for data/history-corrections.json.
//
// Loads the manifest and the pinned raw CSV and checks, independently of the
// generator:
//   - manifest schema, unique ids, source registry completeness;
//   - every non-add correction matches EXACTLY ONE original raw record
//     (unambiguous location, scores agreeing);
//   - no two corrections target the same original record;
//   - no added fixture already exists or duplicates a corrected record;
//   - corrections touch no season outside the eight recovered ones;
//   - the corrected archive has the expected shapes and no same-date club
//     clashes or duplicate directed pairings in the recovered seasons;
//   - all reported counts are derived programmatically from the manifest.
//
// Usage: node scripts/check-corrections.cjs

const { loadRawCsv, parseCsv, TEAM_DISPLAY } = require('./build-history.cjs');
const {
  loadManifest, locateOriginal, fieldDiff, applyCorrections, deriveCounts,
  deriveAccounting,
} = require('./history-corrections.cjs');

const RECOVERED = [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001];
const EXPECTED = {
  uniqueRecords: 215, fieldModifications: 237, additions: 40,
  corrections: 255,
  perSeason: {
    1934: { corrections: 9, fieldModifications: 9, additions: 0 },
    1947: { corrections: 225, fieldModifications: 198, additions: 40 },
    1952: { corrections: 1, fieldModifications: 4, additions: 0 },
    1965: { corrections: 2, fieldModifications: 8, additions: 0 },
    1982: { corrections: 8, fieldModifications: 8, additions: 0 },
    1991: { corrections: 9, fieldModifications: 9, additions: 0 },
    2001: { corrections: 1, fieldModifications: 1, additions: 0 },
  },
};

const manifest = loadManifest();
const rows = parseCsv(loadRawCsv());
const problems = [];

// Unique ids and unambiguous original matching (loadManifest already checks the
// schema, id uniqueness and source keys).
const seenOriginals = new Set();
for (const c of manifest.corrections) {
  if (c.type === 'add-fixture') continue;
  const matches = locateOriginal(rows, c);
  if (matches.length !== 1) {
    problems.push(`${c.id}: original record matched ${matches.length} rows`);
    continue;
  }
  const key = `${c.original.season}|${c.original.date}|${c.original.home}|${c.original.away}`;
  if (seenOriginals.has(key)) problems.push(`${c.id}: another correction targets the same record`);
  seenOriginals.add(key);
  if (!RECOVERED.includes(c.original.season)) {
    problems.push(`${c.id}: original season ${c.original.season} is not a recovered season`);
  }
  if (c.corrected.season !== undefined && !RECOVERED.includes(c.corrected.season)) {
    problems.push(`${c.id}: corrected season ${c.corrected.season} is not a recovered season`);
  }
}

// Added fixtures: must not exist already, must not duplicate each other.
const existing = new Set(rows.map((r) => `${r.season}|${r.date}|${r.home}|${r.away}`));
const added = new Set();
for (const c of manifest.corrections) {
  if (c.type !== 'add-fixture') continue;
  const k = `${c.corrected.season}|${c.corrected.date}|${c.corrected.home}|${c.corrected.away}`;
  if (existing.has(k)) problems.push(`${c.id}: added fixture already exists in the raw CSV`);
  if (added.has(k)) problems.push(`${c.id}: duplicate added fixture`);
  added.add(k);
  if (!RECOVERED.includes(c.corrected.season)) {
    problems.push(`${c.id}: added into non-recovered season ${c.corrected.season}`);
  }
}

// Derived counts.
const counts = deriveCounts(rows, manifest);
for (const k of ['uniqueRecords', 'fieldModifications', 'additions']) {
  if (counts[k] !== EXPECTED[k]) problems.push(`derived ${k} = ${counts[k]}, expected ${EXPECTED[k]}`);
}
if (manifest.corrections.length !== EXPECTED.corrections) {
  problems.push(`corrections = ${manifest.corrections.length}, expected ${EXPECTED.corrections}`);
}
for (const [y, exp] of Object.entries(EXPECTED.perSeason)) {
  const got = counts.perSeason[y] || { corrections: 0, fieldModifications: 0, additions: 0 };
  for (const k of Object.keys(exp)) {
    if (got[k] !== exp[k]) problems.push(`season ${y} ${k} = ${got[k]}, expected ${exp[k]}`);
  }
}

// Corrected archive structure.
const { seasons } = applyCorrections(rows, manifest, (n) =>
  Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, n) ? TEAM_DISPLAY[n] : n);
const SHAPE = { 1934: [240, 16], 1946: [380, 20], 1947: [420, 21], 1952: [306, 18],
  1965: [306, 18], 1982: [240, 16], 1991: [306, 18], 2001: [306, 18] };
for (const s of seasons) {
  const exp = SHAPE[s.y];
  if (!exp) continue;
  const [fx, teams] = exp;
  if (s.matches.length !== fx || s.teams.length !== teams) {
    problems.push(`season ${s.y}: ${s.matches.length} fixtures / ${s.teams.length} teams, expected ${fx}/${teams}`);
  }
  const seen = new Set();
  const byDate = {};
  for (const [date, h, a] of s.matches) {
    const key = `${h}|${a}`;
    if (seen.has(key)) problems.push(`season ${s.y}: duplicate directed pairing ${key}`);
    seen.add(key);
    (byDate[date] = byDate[date] || []).push([h, a]);
  }
  for (const [date, list] of Object.entries(byDate)) {
    const c = {};
    for (const [h, a] of list) { c[h] = (c[h] || 0) + 1; c[a] = (c[a] || 0) + 1; }
    const clash = Object.entries(c).filter(([, n]) => n > 1);
    if (clash.length) problems.push(`season ${s.y}: club clash on ${date}: ${JSON.stringify(clash)}`);
  }
}

if (problems.length) {
  console.error(`FAILED — ${problems.length} problem(s):`);
  for (const p of problems) console.error('  -', p);
  process.exit(1);
}

console.log(`manifest OK: ${manifest.corrections.length} corrections across ${RECOVERED.length} recovered seasons`);
console.log(`derived counts: ${counts.uniqueRecords} unique original records, ` +
  `${counts.fieldModifications} field modifications, ${counts.additions} added fixtures`);

// Per-season accounting (original vs corrected season grouping).
const { acc, touched } = deriveAccounting(rows, manifest);
const resultingTeams = Object.fromEntries(seasons.map((s) => [s.y, s.teams.length]));
const rawTeams = {};
for (const r of rows) {
  (rawTeams[r.season] = rawTeams[r.season] || new Set()).add(r.home);
  rawTeams[r.season].add(r.away);
}
console.log('per-season accounting (grouped by ORIGINAL season; reassignments are');
console.log('counted once as "out" of the original and once as "in" to the corrected season):');
console.log('season | rawFx rawTeams | dateOnly swaps | inFx outFx | adds | resultingFx teams');
for (const y of touched) {
  const a = acc[y];
  console.log(
    `${String(y).padEnd(6)} | ${String(a.originalFixtures).padStart(5)} ${String(rawTeams[y].size).padStart(8)} ` +
    `| ${String(a.dateOnly).padStart(8)} ${String(a.swaps).padStart(5)} ` +
    `| ${String(a.inFromOtherSeasons).padStart(4)} ${String(a.outToOtherSeasons).padStart(5)} ` +
    `| ${String(a.addedFixtures).padStart(4)} | ${String(a.resultingFixtures).padStart(11)} ${String(resultingTeams[y] ?? '?').padStart(5)}`);
}
console.log(`corrected tier-1 rows: ${seasons.length} seasons, ` +
  `${seasons.reduce((s, x) => s + x.matches.length, 0)} fixtures ` +
  `(INCLUDES the excluded 1945-46 championship: 348 fixtures; the archive ` +
  `included in the pages is 93 seasons / 28,516 fixtures + 2025-26 + the ` +
  `current-season snapshot)`);
