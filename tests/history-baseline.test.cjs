const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { buildBaseline, loadReference, TEAM_DISPLAY, KNOWN_EXCLUSIONS, buildCorrected } = require('../scripts/build-history.cjs');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.join(ROOT, 'data', 'raw',
  'italy-37e5b702b25ef5aa9684cd97f181ada8841f67dd.csv');

// The raw input is intentionally untracked (see PLAN-historical-data-audit.md,
// licensing). Skip gracefully when it is not present locally.
const hasInput = fs.existsSync(INPUT);
const SKIP = hasInput ? false :
  'raw CSV not present locally (run: node scripts/fetch-raw-history.cjs)';
if (!hasInput) console.log('skip: raw CSV not present locally - baseline tests are SKIPPED, not passing');

// --- M6 corrective action (finding M1): three distinct verification checks ---
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const REFERENCE = path.join(__dirname, 'fixtures', 'original-baseline-reference.json');

test('original-baseline reference: immutable pinned checksums match the pre-audit commit 0db670d', () => {
  const ref = JSON.parse(fs.readFileSync(REFERENCE, 'utf8'));
  assert.equal(ref.sourceCommit, '0db670d');
  assert.equal(ref.counts.engsoccerdataSeasons, 85);
  assert.equal(ref.counts.fixtures, 26012);
  assert.equal(ref.counts.excludedSeasons, 9);
  let html = null;
  try {
    html = execFileSync('git', ['show', '0db670d:overview.html'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { html = null; }
  if (html === null) return; // git history unavailable in this checkout
  const data = JSON.parse(html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const seasons = data.seasons.filter((s) => s.source === 'engsoccerdata');
  const sha = (o) => require('node:crypto').createHash('sha256')
    .update(JSON.stringify(o)).digest('hex');
  assert.equal(sha(seasons), ref.seasonsSha256, 'pinned seasons sha matches the commit');
  assert.equal(sha(data.excluded), ref.originalExcludedRegisterSha256,
    'pinned register sha matches the commit');
  // the only intentional post-audit register change is the 1945-46 wording
  assert.deepEqual(ref.currentExpectedRegister.map((e) => e.year),
    ref.originalExcludedRegister.map((e) => e.year));
  const diffYears = ref.currentExpectedRegister.filter((e, i) =>
    JSON.stringify(e.reasons) !== JSON.stringify(ref.originalExcludedRegister[i].reasons))
    .map((e) => e.year);
  assert.deepEqual(diffYears, [1945]);
});

test('build-history --verify: reports the three distinct checks and passes', { skip: SKIP }, () => {
  const out = execFileSync('node', ['scripts/build-history.cjs', '--verify'],
    { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /verify A original-baseline seasons .*OK/);
  assert.match(out, /verify A original-baseline exclusion register .*OK/);
  assert.match(out, /verify A preserved-seasons equivalence .*OK/);
  assert.match(out, /verify B corrected reconstruction \(93 seasons \/ 28,516 fixtures\): OK/);
  assert.match(out, /verify B corrected exclusion register .*OK/);
  assert.match(out, /verify C integrated page .*OK/);
});

test('build-history --verify: a tampered reference fails check A with an accurate report', { skip: SKIP }, () => {
  const ref = JSON.parse(fs.readFileSync(REFERENCE, 'utf8'));
  ref.seasonsSha256 = '0'.repeat(64);
  const tmp = path.join(os.tmpdir(), 'tampered-reference.json');
  fs.writeFileSync(tmp, JSON.stringify(ref));
  let out = '';
  try {
    execFileSync('node', ['scripts/build-history.cjs', '--verify', '--verify-reference', tmp],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.fail('verify must fail with a tampered reference');
  } catch (e) {
    out = (e.stdout || '') + (e.stderr || '');
  } finally { fs.rmSync(tmp, { force: true }); }
  assert.match(out, /verify A original-baseline seasons .*FAIL/);
  assert.match(out, /verify FAILED: A original-baseline seasons/);
  assert.match(out, /verify B corrected reconstruction \(93 seasons \/ 28,516 fixtures\): OK/);
});

test('build-history --verify: a broken manifest is reported as a buildCorrected failure, not a register mismatch', { skip: SKIP }, () => {
  const broken = path.join(os.tmpdir(), 'broken-manifest.json');
  fs.writeFileSync(broken, '{"corrections": "not-a-list"}');
  let out = '';
  try {
    execFileSync('node', ['scripts/build-history.cjs', '--verify', '--manifest', broken],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.fail('verify must fail with a broken manifest');
  } catch (e) {
    out = (e.stdout || '') + (e.stderr || '');
  } finally { fs.rmSync(broken, { force: true }); }
  assert.match(out, /buildCorrected failed:/);
  assert.doesNotMatch(out, /verify excluded register: DIFFERENT/);
});

test('baseline: expected number of seasons, exclusions and matches', { skip: SKIP }, () => {
  const { seasons, excluded } = buildBaseline(fs.readFileSync(INPUT, 'utf8'));
  assert.equal(seasons.length, 85);
  assert.equal(excluded.length, 9);
  const total = seasons.reduce((s, x) => s + x.matches.length, 0);
  assert.equal(total, 26012); // all 28,824 CSV rows are tier 1; 2,812 sit in the 9 excluded seasons
  const excludedRows = excluded.reduce((s, e) =>
    s + [240, 348, 370, 390, 306, 306, 240, 306, 306][[1934, 1945, 1946, 1947, 1952, 1965, 1982, 1991, 2001].indexOf(e.year)], 0);
  assert.equal(excludedRows, 2812); // rows inside the 9 excluded seasons
  assert.equal(total + excludedRows, 28824); // every CSV row is accounted for
  assert.deepEqual(seasons.map((s) => s.y)[0], 1929);
  assert.deepEqual(seasons.map((s) => s.y).at(-1), 2024);
});

test('baseline: fixture-level equivalence with the embedded archive', { skip: SKIP }, () => {
  const { seasons, excluded } = buildBaseline(fs.readFileSync(INPUT, 'utf8'));
  const ref = loadReference();
  assert.equal(seasons.length, ref.seasons.length);
  // The 85 unchanged engsoccerdata seasons remain byte-identical to the raw
  // baseline after the M4 integration (recovered seasons carry the
  // 'engsoccerdata-corrected' source and are filtered out above).
  assert.deepEqual(seasons, ref.seasons); // exact: y, teams (names+order), matches (dates, indices, scores, order), source
  // The DEPLOYED exclusion register is now the corrected build's register: the
  // eight recovered seasons are no longer excluded, only 1945 remains.
  const corrected = buildCorrected(fs.readFileSync(INPUT, 'utf8'),
    JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'history-corrections.json'), 'utf8')));
  assert.deepEqual(ref.excluded, corrected.excluded);
  assert.deepEqual(ref.excluded.map((e) => e.year), [1945]);
  // The raw baseline register (pre-correction) still matches KNOWN_EXCLUSIONS.
  assert.deepEqual(excluded.map((e) => [e.year, e.reasons]),
    Object.entries(KNOWN_EXCLUSIONS).map(([y, r]) => [Number(y), r]));
});

test('baseline: deterministic output across repeated runs', { skip: SKIP }, () => {
  const csv = fs.readFileSync(INPUT, 'utf8');
  const a = buildBaseline(csv);
  const b = buildBaseline(csv);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('baseline: no openfootball/open-matchday seasons are produced', { skip: SKIP }, () => {
  const { seasons } = buildBaseline(fs.readFileSync(INPUT, 'utf8'));
  assert.ok(!seasons.some((s) => s.y >= 2025));
  assert.ok(seasons.every((s) => s.source === 'engsoccerdata'));
});

test('baseline: unexpected validation anomalies fail the build', () => {
  // A synthetic season with an anomaly that is not in KNOWN_EXCLUSIONS must
  // throw rather than be silently excluded.
  const csv = [
    '"Date","Season","home","visitor","FT","hgoal","vgoal","tier","division","totgoal","goaldif","result"',
    '"1999-09-01",1999,"Alpha","Beta","1-0",1,0,1,"1",1,1,"H"',
    '"1999-09-01",1999,"Alpha","Beta","1-0",1,0,1,"1",1,1,"H"',
  ].join('\n');
  assert.throws(() => buildBaseline(csv), /Unexpected validation anomalies for season 1999/);
});

test('baseline: known-exclusion register matches the raw baseline register', () => {
  // KNOWN_EXCLUSIONS describes the pre-correction raw baseline (9 seasons).
  // The DEPLOYED register is the corrected build's register, asserted in the
  // fixture-level equivalence test above; the recovered seasons must not be
  // listed there anymore.
  const ref = loadReference();
  const deployedYears = ref.excluded.map((e) => e.year);
  for (const y of [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001])
    assert.ok(!deployedYears.includes(y), `recovered season ${y} must not be excluded`);
  const { excluded } = buildBaseline(fs.readFileSync(INPUT, 'utf8'));
  assert.deepEqual(excluded.map((e) => e.year), Object.keys(KNOWN_EXCLUSIONS).map(Number).sort((a, b) => a - b));
});

test('baseline: team display map covers the updater CANON names', () => {
  // Shared entries with scripts/update-embed.py must agree.
  assert.equal(TEAM_DISPLAY['SSC Napoli'], 'Napoli');
  assert.equal(TEAM_DISPLAY['Lazio Roma'], 'Lazio');
  assert.equal(TEAM_DISPLAY['Torino FC'], 'Torino');
  assert.equal(TEAM_DISPLAY['AC Milan'], 'Milan');
  assert.equal(TEAM_DISPLAY['AS Roma'], 'Roma');
});
