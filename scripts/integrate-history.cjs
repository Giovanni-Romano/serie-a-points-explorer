#!/usr/bin/env node
// M4: integrate the corrected historical archive (build/history/corrected.json,
// produced by `node scripts/build-history.cjs --corrected` from the pinned raw
// CSV + data/history-corrections.json) into the website's authoritative
// embedded dataset (analysis.html). Regenerating the recovered seasons from the
// manifest always reproduces the same archive, so re-running this script is a
// no-op (idempotent). It never touches the raw CSV, the manifest, the
// current-season snapshot (y=2026), the Openfootball 2025-26 season (y=2025),
// or generated pages other than the authoritative analysis.html — the other
// pages are refreshed from it by scripts/build-pages.py.
//
// Usage: node scripts/integrate-history.cjs [--check]
//   --check  verify the integration state without writing anything.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const corrected = JSON.parse(fs.readFileSync(path.join(root, 'build/history/corrected.json'), 'utf8'));
const htmlPath = path.join(root, 'analysis.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const pattern = /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/;
const match = html.match(pattern);
if (!match) throw Error('embedded-data script not found in analysis.html');
const data = JSON.parse(match[1]);

// Recovered seasons (see PLAN-historical-data-audit.md, M1-M3). Everything
// else in the corrected archive must already be embedded byte-for-byte.
const RECOVERED = new Set([1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001]);
const CORRECTED_SOURCE = 'engsoccerdata-corrected';
const CANON_SOURCE = { url: 'https://github.com/jalapic/engsoccerdata/blob/master/data-raw/italy.csv', blob: '37e5b702b25ef5aa9684cd97f181ada8841f67dd', credit: 'James P. Curley, engsoccerdata; non-commercial use' };

const byYear = new Map(data.seasons.map((s) => [s.y, s]));
const currentYear = Math.max(...data.seasons.map((s) => s.y));

function buildSeasons() {
  const seasons = [];
  for (const cs of corrected.seasons) {
    const old = byYear.get(cs.y);
    if (!RECOVERED.has(cs.y)) {
      // Unchanged seasons must match the embedded ones exactly (the corrected
      // rebuild is asserted identical by tests/corrected-history.test.cjs;
      // re-asserted here against the authoritative embedded data).
      if (!old || JSON.stringify(old) !== JSON.stringify({ y: cs.y, teams: cs.teams, matches: cs.matches, source: old.source }))
        throw Error(`unchanged season ${cs.y} differs between archive and embedded data`);
      seasons.push(old);
      continue;
    }
    seasons.push({ y: cs.y, teams: cs.teams, matches: cs.matches, source: CORRECTED_SOURCE });
  }
  // The Openfootball 2025-26 championship and the live 2026-27 snapshot are
  // carried over untouched (byte-identical objects, same key order).
  for (const y of [currentYear - 1, currentYear]) {
    const s = byYear.get(y);
    if (!s) throw Error(`missing embedded season ${y}`);
    seasons.push(s);
  }
  seasons.sort((a, b) => a.y - b.y);
  return seasons;
}

function buildData(seasons) {
  const sources = { ...data.sources };
  sources[CORRECTED_SOURCE] = {
    ...CANON_SOURCE,
    recoveredSeasons: [...RECOVERED].sort((a, b) => a - b),
    provenance: 'Recovered seasons rebuilt from the pinned engsoccerdata raw CSV ' +
      '(blob 37e5b702...) through the documented corrections manifest ' +
      '(data/history-corrections.json): re-dated fixtures, rescheduled rounds, ' +
      'postponed/advanced matches, home/away orientation fixes, missing fixtures ' +
      'and one approved score correction (1934-35 Alessandria-Roma 1-6), each ' +
      'verified against historical football archives (RSSSF round records, ' +
      'Transfermarkt, BDFutbol, club archives and specialist almanacs). See ' +
      'docs/historical-data-audit-m0.json, docs/historical-data-audit-m3-proposals.json ' +
      'and docs/historical-validation-m3.json.',
  };
  return { retrieved: data.retrieved, seasons, excluded: corrected.excluded, sources };
}
const seasons = buildSeasons();
const next = buildData(seasons);
const serialized = JSON.stringify(next);
const existing = JSON.stringify(data);
const changed = serialized !== existing;

if (process.argv.includes('--check')) {
  const fixtures = seasons.reduce((t, s) => t + s.matches.length, 0);
  const completed = seasons.filter((s) => s.y < currentYear).length;
  console.log(`entries=${seasons.length} completed=${completed} fixtures=${fixtures} ` +
    `recovered=${seasons.filter((s) => s.source === CORRECTED_SOURCE).length} ` +
    `integration=${changed ? 'PENDING' : 'APPLIED'}`);
  process.exit(0);
}

if (!changed) {
  console.log('integration already applied (idempotent no-op)');
  process.exit(0);
}

// Sanity gates before writing. All expectations are DERIVED from the validated
// inputs (the corrected archive plus the preserved separately sourced seasons
// and the preserved current-season snapshot), so the gates never depend on a
// particular live-season fixture count and keep passing as the current season
// progresses. The script reads only the local files; it never fetches or
// replaces the current-season snapshot — the latest embedded snapshot is
// carried over byte-identically.
//
// Strict historical invariants (independent of the live season): 93
// engsoccerdata-derived completed seasons totalling 28,516 fixtures. These are
// enforced by scripts/build-history.cjs and tests/corrected-history.test.cjs
// and re-asserted here against the archive actually being integrated.
const correctedFixtures = corrected.seasons.reduce((t, s) => t + s.matches.length, 0);
const openfootball = byYear.get(currentYear - 1);
const snapshot = byYear.get(currentYear);
if (corrected.seasons.length !== 93)
  throw Error(`historical invariant: expected 93 corrected archive seasons, got ${corrected.seasons.length}`);
if (correctedFixtures !== 28516)
  throw Error(`historical invariant: expected 28516 corrected archive fixtures, got ${correctedFixtures}`);
if (!openfootball || !snapshot) throw Error('missing separately sourced seasons in embedded data');
const expectedEntries = corrected.seasons.length + 2;
const expectedCompleted = corrected.seasons.length + 1; // everything except the in-progress snapshot
const expectedFixtures = correctedFixtures + openfootball.matches.length + snapshot.matches.length;
const fixtures = seasons.reduce((t, s) => t + s.matches.length, 0);
const completed = seasons.filter((s) => s.y < currentYear).length;
if (seasons.length !== expectedEntries)
  throw Error(`expected ${expectedEntries} season entries, got ${seasons.length}`);
if (completed !== expectedCompleted)
  throw Error(`expected ${expectedCompleted} completed seasons, got ${completed}`);
if (fixtures !== expectedFixtures)
  throw Error(`expected ${expectedFixtures} total fixtures, got ${fixtures}`);
// The preserved seasons must be carried over byte-identically.
for (const s of [openfootball, snapshot]) {
  const carried = seasons.find((x) => x.y === s.y);
  if (JSON.stringify(carried) !== JSON.stringify(s))
    throw Error(`preserved season ${s.y} was modified by integration`);
}
for (const y of RECOVERED) {
  const s = seasons.find((x) => x.y === y);
  if (!s || s.source !== CORRECTED_SOURCE) throw Error(`recovered season ${y} missing`);
  const n = s.teams.length;
  if (s.matches.length !== n * (n - 1)) throw Error(`recovered season ${y} incomplete`);
}

fs.writeFileSync(htmlPath, html.replace(pattern,
  '<script id="embedded-data" type="application/json">' + serialized + '</script>'));
console.log(`integrated: ${seasons.length} entries, ${completed} completed, ${fixtures} fixtures ` +
  `(${seasons.filter((s) => s.source === CORRECTED_SOURCE).length} recovered seasons, ` +
  `${seasons.reduce((t, s) => t + (s.source === CORRECTED_SOURCE ? s.matches.length : 0), 0)} new fixtures)`);
console.log('next: node scripts/calibrate-priors.cjs && node scripts/build-early-season.cjs && python3 scripts/build-pages.py');