// H2 corrective action: robustness tests for scripts/integrate-history.cjs
// exercising the ACTUAL pending-integration path (not the idempotence early
// exit) with isolated inputs and different valid current-season fixture
// counts. The corrected archive is synthesized to satisfy the strict
// historical invariants (93 seasons / 28,516 fixtures / true recovered shapes)
// so the tests are self-contained and independent of the raw CSV.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'integrate-history.cjs');
const PAGE = path.join(ROOT, 'analysis.html');

const readEmbedded = (file) => JSON.parse(fs.readFileSync(file, 'utf8')
  .match(/<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);

// round-robin fixture list for n clubs: every ordered pair once, dated
function roundRobin(n, startDate) {
  const teams = Array.from({ length: n }, (_, i) => `Club${String(i).padStart(2, '0')}`);
  const pairs = [];
  for (let h = 0; h < n; h++) for (let a = 0; a < n; a++) if (h !== a) pairs.push([h, a]);
  return pairs.map(([h, a], i) => {
    const d = new Date(startDate);
    d.setDate(d.getDate() + Math.floor(i / (n / 2)));
    return [d.toISOString().slice(0, 10), h, a, 1, 0];
  });
}
const clubs = (n) => Array.from({ length: n }, (_, i) => `Club${String(i).padStart(2, '0')}`);
function snapshot2025() {
  return { y: 2025, teams: clubs(20), matches: roundRobin(20, '2025-08-01'), source: 'openfootball' };
}

// Synthetic corrected archive: 25x20-club (380) + 32x18-club (306) +
// 28x16-club (240) engsoccerdata seasons = 26,012 fixtures across 85 seasons,
// plus the 8 recovered seasons with their true shapes (2,504 fixtures)
// => 93 seasons / 28,516 fixtures, the strict historical invariants.
function syntheticCorrectedArchive() {
  const skip = new Set([1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001, 2025, 2026]);
  const nextYear = (() => { let y = 1900; return () => { while (skip.has(y)) y++; return y++; }; })();
  const seasons = [];
  const shapes = [[25, 20, '1990-08-01'], [32, 18, '1991-08-01'], [28, 16, '1992-08-01']];
  for (const [count, n, start] of shapes) {
    for (let k = 0; k < count; k++) {
      seasons.push({ y: nextYear(), teams: clubs(n), matches: roundRobin(n, start), source: 'engsoccerdata' });
    }
  }
  const recovered = [[1934, 16], [1946, 20], [1947, 21], [1952, 18], [1965, 18],
    [1982, 16], [1991, 18], [2001, 18]];
  for (const [y, n] of recovered) {
    seasons.push({ y, teams: clubs(n), matches: roundRobin(n, `${y}-09-01`), source: 'engsoccerdata' });
  }
  seasons.sort((a, b) => a.y - b.y);
  const fixtures = seasons.reduce((t, s) => t + s.matches.length, 0);
  assert.equal(seasons.length, 93);
  assert.equal(fixtures, 28516);
  return { generatedFrom: { synthetic: true }, seasons, excluded: [
    { year: 1945, reasons: ['synthetic excluded season'] } ] };
}

// Pre-integration page: all engsoccerdata seasons of the archive, the
// Openfootball 2025-26 season, and the current snapshot truncated to
// `snapshotMatches` fixtures; no corrected provenance key yet (pending).
function syntheticPage(archive, snapshot2026, snapshotMatches) {
  const snapshot = { ...snapshot2026, matches: snapshot2026.matches.slice(0, snapshotMatches) };
  const seasons = archive.seasons
    .filter((s) => s.y < 2025)
    .map((s) => ({ y: s.y, teams: s.teams, matches: s.matches, source: 'engsoccerdata' }));
  seasons.push(snapshot2025(), snapshot);
  seasons.sort((a, b) => a.y - b.y);
  const data = { retrieved: '2026-12-01', seasons, excluded: [
    { year: 1945, reasons: ['synthetic excluded season'] } ], sources: { 'engsoccerdata': {} } };
  return `<!DOCTYPE html><html><body><script id="embedded-data" type="application/json">${JSON.stringify(data)}</script></body></html>`;
}

function isolatedRoot(archive, snapshot2026, snapshotMatches) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm6-integration-'));
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.mkdirSync(path.join(tmp, 'build', 'history'), { recursive: true });
  fs.copyFileSync(SCRIPT, path.join(tmp, 'scripts', 'integrate-history.cjs'));
  fs.writeFileSync(path.join(tmp, 'build', 'history', 'corrected.json'),
    JSON.stringify(archive));
  fs.writeFileSync(path.join(tmp, 'analysis.html'),
    syntheticPage(archive, snapshot2026, snapshotMatches));
  return tmp;
}

const REAL_SNAPSHOT = readEmbedded(PAGE).seasons.find((s) => s.y === 2026);

function runIntegration(tmp) {
  return execFileSync('node', [path.join(tmp, 'scripts', 'integrate-history.cjs')],
    { cwd: tmp, encoding: 'utf8' });
}
const afterState = (tmp) => readEmbedded(path.join(tmp, 'analysis.html'));

test('integration robustness: pending path with the original 128-match snapshot', () => {
  const archive = syntheticCorrectedArchive();
  const tmp = isolatedRoot(archive, REAL_SNAPSHOT, 128);
  try {
    const out = runIntegration(tmp);
    assert.match(out, /integrated: 95 entries, 94 completed, 29024 fixtures/);
    const after = afterState(tmp);
    assert.equal(after.seasons.length, 95);
    assert.equal(after.seasons.reduce((t, s) => t + s.matches.length, 0), 29024);
    assert.equal(after.retrieved, '2026-12-01');
    assert.deepEqual(after.seasons.find((s) => s.y === 2026),
      { ...REAL_SNAPSHOT, matches: REAL_SNAPSHOT.matches.slice(0, 128) });
    assert.deepEqual(after.seasons.find((s) => s.y === 2025), snapshot2025());
    for (const cs of archive.seasons) {
      const s = after.seasons.find((x) => x.y === cs.y);
      assert.deepEqual(s.matches, cs.matches, `season ${cs.y}`);
      assert.equal(s.source, [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001].includes(cs.y)
        ? 'engsoccerdata-corrected' : 'engsoccerdata');
    }
    assert.ok(after.sources['engsoccerdata-corrected'], 'corrected provenance added');
    assert.match(runIntegration(tmp), /idempotent no-op/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('integration robustness: pending path with a legitimate 138-match snapshot', () => {
  const archive = syntheticCorrectedArchive();
  const extended = JSON.parse(JSON.stringify(REAL_SNAPSHOT));
  for (let k = 0; k < 10; k++) {
    extended.matches.push(['2026-12-08', (2 * k) % 20, (2 * k + 7) % 20, 1, 1]);
  }
  const tmp = isolatedRoot(archive, extended, 138);
  try {
    assert.match(runIntegration(tmp), /integrated: 95 entries, 94 completed, 29034 fixtures/);
    const after = afterState(tmp);
    assert.equal(after.seasons.reduce((t, s) => t + s.matches.length, 0), 29034);
    assert.deepEqual(after.seasons.find((s) => s.y === 2026), extended,
      'snapshot preserved byte-identically including the 10 extra fixtures');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('integration robustness: pending path with another valid synthetic snapshot (100 matches)', () => {
  const archive = syntheticCorrectedArchive();
  const tmp = isolatedRoot(archive, REAL_SNAPSHOT, 100);
  try {
    assert.match(runIntegration(tmp), /integrated: 95 entries, 94 completed, 28996 fixtures/);
    const after = afterState(tmp);
    assert.equal(after.seasons.find((s) => s.y === 2026).matches.length, 100);
    assert.equal(after.seasons.length, 95);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('integration robustness: malformed corrected archive fails loudly', () => {
  const archive = syntheticCorrectedArchive();
  // corrupt one recovered season's shape while keeping the archive total, so
  // the recovered-shape gate (not the aggregate invariant) catches it
  archive.seasons.find((s) => s.y === 1947).matches.pop();
  archive.seasons.find((s) => s.y === 1934).matches.push(['1934-10-07', 0, 1, 1, 0]);
  const tmp = isolatedRoot(archive, REAL_SNAPSHOT, 128);
  try {
    assert.throws(() => runIntegration(tmp), /recovered season (1947|1934) incomplete/);
    const html = fs.readFileSync(path.join(tmp, 'analysis.html'), 'utf8');
    assert.match(html, /"retrieved":"2026-12-01"/);
    assert.ok(!html.includes('engsoccerdata-corrected'), 'page untouched on failure');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('integration robustness: an archive that changes an already-embedded season fails loudly', () => {
  const archive = syntheticCorrectedArchive();
  const tmp = isolatedRoot(archive, REAL_SNAPSHOT, 128);
  try {
    // tamper with a NON-recovered season after the page was built from the
    // same archive, so the archive and the embedded data disagree
    archive.seasons.find((s) => s.y === 1900).matches[0][3] = 9;
    fs.writeFileSync(path.join(tmp, 'build', 'history', 'corrected.json'),
      JSON.stringify(archive));
    assert.throws(() => runIntegration(tmp),
      /unchanged season 1900 differs between archive and embedded data/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('integration robustness: archive violating the historical fixture invariant fails loudly', () => {
  const archive = syntheticCorrectedArchive();
  archive.seasons.find((s) => s.y === 1934).matches.pop();
  const tmp = isolatedRoot(archive, REAL_SNAPSHOT, 128);
  try {
    assert.throws(() => runIntegration(tmp), /historical invariant: expected 28516/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});