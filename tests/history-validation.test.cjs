const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const REPORT = path.join(ROOT, 'docs', 'historical-validation-m3.json');

test('M3 independent validation report exists and covers all eight recovered seasons', () => {
  const r = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  assert.deepEqual(Object.keys(r.seasons).sort(),
    ['1934', '1946', '1947', '1952', '1965', '1982', '1991', '2001']);
  assert.equal(r.unallowlistedProblems.length, 0,
    'no unallowlisted validation problems may be recorded');
});

test('M3: RSSSF fixture-level comparison results', () => {
  const r = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  const expected = { 1934: 240, 1946: 380, 1947: 420, 1952: 306,
    1965: 306, 1982: 240, 1991: 306, 2001: 306 };
  for (const [y, n] of Object.entries(expected)) {
    const fx = r.seasons[y].fixtures;
    assert.equal(fx.archive, n, `season ${y} archive fixture count`);
    // after the approved 1934-35 Alessandria-Roma score correction, every
    // fixture of all eight seasons agrees with RSSSF exactly
    assert.equal(fx.onlyInRsssf.length + fx.onlyInArchive.length, 0,
      `season ${y}: unexplained fixture differences`);
    assert.equal(fx.nameResolutionMisses, 0, `season ${y}: all RSSSF names resolve`);
  }
});

test('M3: round-by-round standings agree with every printed RSSSF table', () => {
  const r = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  // matched + classified page artifacts must account for every printed table
  for (const [y, s] of Object.entries(r.seasons)) {
    assert.equal(s.standings.mismatched, 0, `season ${y}: no unclassified standings mismatch`);
    assert.ok(s.standings.matched + s.standings.classifiedPageArtifacts ===
      s.standings.roundsWithTable, `season ${y}: all tables accounted for`);
  }
  // 1947-48: exactly the documented Lucchese transcription offset (39 tables,
  // rounds 3-42, one team, constant -2)
  const s47 = r.seasons['1947'].standings;
  assert.equal(s47.classifiedPageArtifacts, 39);
  assert.ok(s47.artifactDetails.every(
    (a) => a.classified.includes('Lucchese') || a.classified.includes('transcription offset')));
});

test('M3: the 1934-35 Alessandria-Roma score correction is applied (allowlist empty)', () => {
  const r = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  // After the approved correction the archive agrees with RSSSF on every fixture.
  assert.equal(r.discrepancies.length, 0);
  assert.equal(r.seasons['1934'].fixtures.matched, 240);
  assert.equal(r.seasons['1934'].fixtures.onlyInRsssf.length, 0);
  assert.equal(r.seasons['1934'].fixtures.onlyInArchive.length, 0);
  // historical per-era scoring conventions are recorded
  assert.match(r.scoring, /2W\+D/);
  assert.match(r.scoring, /2001-02/);
  // date coverage is reported and does not overclaim
  assert.ok(r.dateCoverage && r.dateCoverage['1947-48'].includes('PER-FIXTURE'));
  assert.match(r.dateCoverage.note, /does NOT verify every historical/);
});

test('M3: 2001-02 RSSSF final table identical in every field', () => {
  const r = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  assert.equal(r.seasons['2001'].finalTable.differences.length, 0);
  assert.ok(r.seasons['2001'].finalTable.rows >= 18);
});
