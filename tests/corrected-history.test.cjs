const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {
  buildBaseline, buildCorrected, diffAgainstBaseline, loadRawCsv, parseCsv,
  PINNED_RAW_INPUT, KNOWN_EXCLUSIONS, validateSeasonStrict,
} = require('../scripts/build-history.cjs');
const { applyCorrections, loadManifest } = require('../scripts/history-corrections.cjs');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.join(ROOT, 'data', 'raw',
  'italy-37e5b702b25ef5aa9684cd97f181ada8841f67dd.csv');
const CORRECTED_OUTPUT = path.join(ROOT, 'build', 'history', 'corrected.json');
const SKIP = fs.existsSync(INPUT)
  ? false : 'raw CSV not present locally (run: node scripts/fetch-raw-history.cjs)';
if (SKIP) console.log('skip: raw CSV not present locally - corrected-archive tests are SKIPPED, not passing');

const csv = SKIP ? null : loadRawCsv(INPUT);
const baseline = SKIP ? null : buildBaseline(csv);
const manifest = SKIP ? null : loadManifest();
const build = SKIP ? null : buildCorrected(csv, manifest);

const RECOVERED = [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001];

// --- acceptance criteria -----------------------------------------------------

test('corrected archive: 93 seasons, 28,516 fixtures, approved recovered shapes', { skip: SKIP }, () => {
  assert.equal(build.seasons.length, 93);
  assert.equal(build.seasons.reduce((t, s) => t + s.matches.length, 0), 28516);
  const expected = { 1934: [16, 240], 1946: [20, 380], 1947: [21, 420], 1952: [18, 306],
    1965: [18, 306], 1982: [16, 240], 1991: [18, 306], 2001: [18, 306] };
  for (const y of RECOVERED) {
    const s = build.seasons.find((x) => x.y === y);
    assert.ok(s, `season ${y} must be included`);
    assert.deepEqual([s.teams.length, s.matches.length], expected[y], `season ${y}`);
    assert.equal(s.source, 'engsoccerdata-corrected');
    // complete double round-robin: one fixture per ordered pair, 2(n-1) per team
    assert.equal(new Set(s.matches.map(([, h, a]) => `${h}|${a}`)).size, expected[y][0] * (expected[y][0] - 1));
  }
  for (const s of build.seasons) {
    if (!RECOVERED.includes(s.y)) assert.equal(s.source, 'engsoccerdata');
  }
});

test('corrected archive: exclusions, wartime absences and record accounting', { skip: SKIP }, () => {
  // 1945-46: intentional methodological exclusion with its exact baseline reasons.
  assert.deepEqual(build.excluded.map((e) => e.year), [1945]);
  assert.deepEqual(build.excluded[0].reasons, KNOWN_EXCLUSIONS[1945]);
  // 1943-44 and 1944-45: no championship played — documented separately.
  assert.deepEqual(build.wartimeAbsences, [1943, 1944]);
  // 28,824 raw + 40 added = 28,516 included + 348 intentionally excluded.
  const a = build.accounting;
  assert.equal(a.rawRecords, 28824);
  assert.equal(a.addedFixtures, 40);
  assert.equal(a.correctedRecords, 28864);
  assert.equal(a.includedFixtures, 28516);
  assert.equal(a.intentionallyExcludedFixtures, 348);
  assert.equal(a.rawRecords + a.addedFixtures, a.includedFixtures + a.intentionallyExcludedFixtures);
});

test('corrected archive: all 85 previously included seasons identical in every field', { skip: SKIP }, () => {
  const diff = diffAgainstBaseline(baseline, build);
  assert.equal(diff.previouslyIncludedSeasons, 85);
  assert.equal(diff.identicalSeasons.length, 85);
  assert.deepEqual(diff.changedSeasons, []);
  assert.deepEqual(diff.removedSeasons, []);
  assert.deepEqual(diff.addedSeasons, RECOVERED);
  assert.deepEqual(diff.excludedRegisterBefore, [1934, 1945, 1946, 1947, 1952, 1965, 1982, 1991, 2001]);
  assert.deepEqual(diff.excludedRegisterAfter, [1945]);
  assert.ok(diff.allPreviouslyIncludedIdentical);
  assert.ok(diff.recoveredSeasonsAsExpected);
  assert.ok(diff.exclusionRegisterAsExpected);
  // field-by-field: same arrays, same order, same source metadata for untouched seasons
  for (const s of baseline.seasons) {
    const c = build.seasons.find((x) => x.y === s.y);
    assert.deepEqual(c, s, `season ${s.y} must be byte-identical`);
  }
});

// --- determinism and idempotence ---------------------------------------------

test('corrected archive: deterministic across independent executions', { skip: SKIP }, () => {
  const a = buildCorrected(loadRawCsv(INPUT), manifest);
  const b = buildCorrected(loadRawCsv(INPUT), manifest);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('corrected archive: CLI writes byte-identical output on repeated runs (no accumulation)', { skip: SKIP }, () => {
  const run = () => execFileSync('node', ['scripts/build-history.cjs', '--corrected'],
    { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
  run();
  const first = fs.readFileSync(CORRECTED_OUTPUT, 'utf8');
  run();
  const second = fs.readFileSync(CORRECTED_OUTPUT, 'utf8');
  assert.equal(first, second);
  assert.ok(first.includes('"includedSeasons":93'));
});

test('idempotence: applying the manifest to already-corrected rows fails loudly', { skip: SKIP }, () => {
  const correctedRows = [];
  for (const s of build.seasons) {
    for (const [date, h, a, hg, vg] of s.matches) {
      correctedRows.push({ season: s.y, date, home: h, away: a, hg, vg, tier: '1' });
    }
  }
  // The original records no longer exist in a corrected archive -> hard error
  // ("the input may already be corrected") instead of a silent re-correction.
  // Checksum verification would reject such an input even earlier.
  assert.throws(() => applyCorrections(correctedRows, manifest, (n) => n),
    /original record not found in the raw input.*may already be corrected/s);
  // An already-corrected dataset can never pass raw-input verification.
  assert.throws(() => {
    const { verifyRawInput } = require('../scripts/build-history.cjs');
    verifyRawInput(fs.readFileSync(CORRECTED_OUTPUT, 'utf8'));
  }, /does not match the pinned/);
});

// --- failure-mode tests on synthetic inputs ----------------------------------

// Synthetic complete 4-team season: 12 fixtures (4x3), 6 per team, unique
// (date, home) ordering keys, no same-date clashes.
function syntheticSeasonRows(season, mutate) {
  const pairs = [['Alpha', 'Beta'], ['Gamma', 'Delta'], ['Alpha', 'Gamma'],
    ['Beta', 'Delta'], ['Alpha', 'Delta'], ['Beta', 'Gamma']];
  const rows = [];
  let day = 1;
  for (const [h, a] of pairs) {
    for (const [home, away] of [[h, a], [a, h]]) {
      const date = `2000-01-${String(day).padStart(2, '0')}`;
      day += 1;
      rows.push({ season, date, home, away, hg: 1, vg: 0, tier: '1' });
    }
  }
  return mutate ? mutate(rows) : rows;
}

function syntheticCsv(rows) {
  const head = '"Date","Season","home","visitor","FT","hgoal","vgoal","tier","division","totgoal","goaldif","result"';
  const body = rows.map((r) =>
    `"${r.date}",${r.season},"${r.home}","${r.away}","${r.hg}-${r.vg}",${r.hg},${r.vg},1,"1",${r.hg + r.vg},${r.hg - r.vg},"H"`);
  return [head, ...body].join('\n');
}

function syntheticManifest(corrections) {
  return {
    schema: 'history-corrections/1',
    sourceRegistry: { t: { name: 'synthetic', url: 'https://example.invalid/', retrieved: '2000-01-01', attribution: 'test' } },
    corrections: corrections.map((c) => ({ sources: ['t'], ...c })),
  };
}

test('failure mode: correction targeting a nonexistent original record', () => {
  const rows = syntheticSeasonRows(1999);
  const m = syntheticManifest([{
    id: 'X1', type: 'redate', season: 1999,
    original: { season: 1999, date: '2000-01-01', home: 'Alpha', away: 'Zeta', hg: 1, vg: 0 },
    corrected: { season: 1999, date: '2000-01-02', home: 'Alpha', away: 'Zeta', hg: 1, vg: 0 },
  }]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /original record not found in the raw input/);
});

test('failure mode: ambiguous original record (duplicated row in the raw input)', () => {
  const rows = syntheticSeasonRows(1999, (r) => [...r, { ...r[0] }]); // duplicate first fixture
  const m = syntheticManifest([{
    id: 'X2', type: 'redate', season: 1999,
    original: { season: 1999, date: rows[0].date, home: rows[0].home, away: rows[0].away, hg: 1, vg: 0 },
    corrected: { season: 1999, date: '2000-02-01', home: rows[0].home, away: rows[0].away, hg: 1, vg: 0 },
  }]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /failed strict validation/);
});

test('failure mode: two corrections targeting the same original record', () => {
  const rows = syntheticSeasonRows(1999);
  const orig = { season: 1999, date: '2000-01-01', home: 'Alpha', away: 'Beta', hg: 1, vg: 0 };
  const m = syntheticManifest([
    { id: 'X3', type: 'redate', season: 1999, original: orig,
      corrected: { ...orig, date: '2000-02-01' } },
    { id: 'X4', type: 'redate', season: 1999, original: orig,
      corrected: { ...orig, date: '2000-02-02' } },
  ]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /two corrections target the same original record/);
});

test('failure mode: incorrect expected original score', () => {
  const rows = syntheticSeasonRows(1999);
  const m = syntheticManifest([{
    id: 'X5', type: 'redate', season: 1999,
    original: { season: 1999, date: '2000-01-01', home: 'Alpha', away: 'Beta', hg: 2, vg: 0 },
    corrected: { season: 1999, date: '2000-02-01', home: 'Alpha', away: 'Beta', hg: 2, vg: 0 },
  }]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /score mismatch against raw CSV/);
});

test('failure mode: duplicate added fixture', () => {
  const rows = syntheticSeasonRows(1999);
  const m = syntheticManifest([
    { id: 'X6', type: 'add-fixture', season: 1999,
      corrected: { season: 1999, date: '2000-03-01', home: 'Alpha', away: 'Beta', hg: 1, vg: 0 } },
    { id: 'X7', type: 'add-fixture', season: 1999,
      corrected: { season: 1999, date: '2000-03-01', home: 'Alpha', away: 'Beta', hg: 1, vg: 0 } },
  ]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /failed strict validation/);
});

test('failure mode: missing fixture / unexpected season validation failure', () => {
  const rows = syntheticSeasonRows(1999, (r) => r.slice(1)); // drop one fixture
  const m = syntheticManifest([]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /failed validation after corrections/);
  const problems = validateSeasonStrict(1999, rows);
  assert.ok(problems.some((p) => /fixtures; expected/.test(p)));
  assert.ok(problems.some((p) => /distinct directed pairings/.test(p) || /matches per team/.test(p)));
});

test('failure mode: invalid directed pairing (a club plays itself)', () => {
  const rows = syntheticSeasonRows(1999, (r) => {
    r[0] = { ...r[0], away: 'Alpha' }; // Alpha v Alpha
    return r;
  });
  assert.ok(validateSeasonStrict(1999, rows).length > 0);
  const m = syntheticManifest([]);
  assert.throws(() => buildCorrected(syntheticCsv(rows), m), /failed validation after corrections/);
});

test('offline: the corrected build performs no network access', { skip: SKIP }, () => {
  // The build pipeline (loadRawCsv -> buildCorrected) uses only fs/crypto; the
  // network module (https) is required solely by scripts/fetch-raw-history.cjs.
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'build-history.cjs'), 'utf8');
  assert.ok(!src.includes("require('https')"));
  assert.ok(!src.includes('fetch('));
  const lib = fs.readFileSync(path.join(ROOT, 'scripts', 'history-corrections.cjs'), 'utf8');
  assert.ok(!lib.includes("require('https')"));
});

// --- M3 amendments (approved 2026-12-06): 1947-48 fixture-level chronology ---

const season1947 = SKIP ? null : build.seasons.find((s) => s.y === 1947);
const name = (i) => season1947.teams[i];
const fx = (home, away) => SKIP ? null : season1947.matches.find(
  (m) => name(m[1]) === home && name(m[2]) === away);

test('1947-48 regression: Salernitana-Genoa was played in advance (9 Nov 1947)', { skip: SKIP }, () => {
  const f = fx('Salernitana', 'Genoa');
  assert.ok(f, 'fixture present');
  assert.equal(f[0], '1947-11-09');
  assert.equal(`${f[3]}-${f[4]}`, '4-1');
  // It precedes the rest of matchday 15, which stays on the 1 January midweek date.
  const jan1 = season1947.matches.filter((g) => g[0] === '1948-01-01');
  assert.ok(jan1.length >= 8, 'the rest of matchday 15 stays on 1948-01-01');
  assert.ok(jan1.every((g) => name(g[1]) !== 'Salernitana' && name(g[2]) !== 'Salernitana'));
});

test('1947-48 regression: Alessandria-Sampdoria postponed to 4 April 1948', { skip: SKIP }, () => {
  const f = fx('US Alessandria 1912', 'Sampdoria');
  assert.ok(f);
  assert.equal(f[0], '1948-04-04');
  assert.equal(`${f[3]}-${f[4]}`, '1-1');
});

test('1947-48 regression: postponed 23a fixtures (4 and 11 March 1948)', { skip: SKIP }, () => {
  const bl = fx('Bologna', 'Lucchese');
  assert.ok(bl);
  assert.equal(bl[0], '1948-03-04');
  assert.equal(`${bl[3]}-${bl[4]}`, '2-2');
  const va = fx('Vicenza', 'US Alessandria 1912');
  assert.ok(va);
  assert.equal(va[0], '1948-03-11');
  assert.equal(`${va[3]}-${va[4]}`, '0-3');
});

test('1947-48 regression: complete fixture-specific 30a calendar (election week)', { skip: SKIP }, () => {
  const expected = [
    ['1948-04-15', 'Inter', 'Livorno', '1-0'],
    ['1948-04-17', 'Atalanta', 'Milan', '1-0'],
    ['1948-04-17', 'Bologna', 'Vicenza', '2-1'],
    ['1948-04-17', 'Fiorentina', 'AS Bari', '2-0'],
    ['1948-04-17', 'Lucchese', 'US Alessandria 1912', '2-1'],
    ['1948-04-17', 'Salernitana', 'Torino', '1-4'],
    ['1948-04-17', 'Unione Triestina', 'Pro Patria', '4-1'],
    ['1948-04-21', 'Juventus', 'Napoli', '1-3'],
    ['1948-04-21', 'Roma', 'Lazio', '0-2'],
    ['1948-04-22', 'Sampdoria', 'Genoa', '1-1'],
  ];
  for (const [date, home, away, score] of expected) {
    const f = fx(home, away);
    assert.ok(f, `30a fixture ${home} v ${away} present`);
    assert.equal(f[0], date, `${home} v ${away} date`);
    assert.equal(`${f[3]}-${f[4]}`, score, `${home} v ${away} score unchanged`);
  }
});

test('1934-35 regression: Alessandria-Roma corrected from 1-1 to 1-6 (6 Jan 1935)', { skip: SKIP }, () => {
  const s = build.seasons.find((x) => x.y === 1934);
  const nm = (i) => s.teams[i];
  const f = s.matches.find((m) => nm(m[1]) === 'US Alessandria 1912' && nm(m[2]) === 'Roma');
  assert.ok(f, 'fixture present');
  assert.equal(f[0], '1935-01-06', 'date unchanged');
  assert.equal(`${f[3]}-${f[4]}`, '1-6', 'score corrected to 1-6');
  // historical final reference table (2W+D): Roma 14W 7D 9L 63-38 = 35 pts;
  // Alessandria 12W 5D 13L 44-48 = 29 pts
  const stats = {};
  for (const [date, h, a, hg, vg] of s.matches) {
    for (const [i, gs, gc] of [[h, hg, vg], [a, vg, hg]]) {
      const t = stats[nm(i)] = stats[nm(i)] || { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0 };
      t.P++; t.GF += gs; t.GA += gc;
      if (gs > gc) t.W++; else if (gs === gc) t.D++; else t.L++;
    }
  }
  assert.deepEqual(stats.Roma, { P: 30, W: 14, D: 7, L: 9, GF: 63, GA: 38 });
  assert.equal(stats.Roma.W * 2 + stats.Roma.D, 35);
  assert.deepEqual(stats['US Alessandria 1912'], { P: 30, W: 12, D: 5, L: 13, GF: 44, GA: 48 });
  assert.equal(stats['US Alessandria 1912'].W * 2 + stats['US Alessandria 1912'].D, 29);
  // historical intermediate reference (Adamoli): after matchday 11, Roma 16 pts,
  // Alessandria 10 pts under the historical 2W+D convention
  const after11 = {};
  for (const m of s.matches) {
    if (m[0] > '1935-01-06') continue;
    for (const [i, gs, gc] of [[m[1], m[3], m[4]], [m[2], m[4], m[3]]]) {
      const t = nm(i);
      after11[t] = after11[t] || { pts: 0, played: 0 };
      after11[t].pts += gs > gc ? 2 : gs === gc ? 1 : 0;
      after11[t].played++;
    }
  }
  assert.equal(after11.Roma.pts, 16);
  assert.equal(after11['US Alessandria 1912'].pts, 10);
});

test('1947-48 regression: 420 fixtures, 21 teams x 40 matches, each pairing once, no same-date club clash', { skip: SKIP }, () => {
  assert.equal(season1947.matches.length, 420);
  const played = new Map();
  for (const m of season1947.matches) {
    for (const i of [m[1], m[2]]) played.set(i, (played.get(i) || 0) + 1);
  }
  assert.equal(played.size, 21);
  for (const [i, n] of played) assert.equal(n, 40, `${name(i)} plays 40 matches`);
  assert.equal(new Set(season1947.matches.map((m) => `${m[1]}|${m[2]}`)).size, 420,
    'every ordered home/away pairing occurs exactly once');
  const seen = new Set();
  for (const m of season1947.matches) {
    for (const i of [m[1], m[2]]) {
      const k = `${m[0]}|${i}`;
      assert.ok(!seen.has(k), `no same-date club clash: ${k}`);
      seen.add(k);
    }
  }
});


// --- supplementary RSSSF regression benchmarks (independent reconstruction) --
// Reference values reconstructed independently from the RSSSF 1947-48 round
// records (https://www.rsssf.org/tablesi/ital48.html), supplied as an external
// numerical benchmark. Points are match-earned (no sanctions), schedule
// adjustment disabled. "n" counts matches actually played per club (the
// archive stores playing dates, not scheduled round numbers; Torino completed
// its 40 matches on 1948-06-27, before every other club, whose 40th match fell
// on the final date 1948-07-04 — the engine's "first n matches per club"
// semantics handle this correctly).
const season1947Bench = build.seasons.find((s) => s.y === 1947);
const torinoIdxBench = season1947Bench.teams.findIndex((t) => t === 'Torino');
const cumulative = (n) => {
  // points after each club's first n matches, by playing date
  const perClub = season1947Bench.teams.map(() => []);
  for (const [date, h, a, hg, ag] of season1947Bench.matches) {
    const homeGoals = Number(hg), awayGoals = Number(ag);
    for (const [i, gf, ga] of [[h, homeGoals, awayGoals], [a, awayGoals, homeGoals]]) {
      perClub[i].push({ date, gf, ga });
    }
  }
  return perClub.map((list) => {
    const first = list.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(0, n);
    const w = first.filter((m) => m.gf > m.ga).length;
    const d = first.filter((m) => m.gf === m.ga).length;
    return { w, d, p2: w * 2 + d, p3: w * 3 + d };
  });
};
test('1947-48 supplementary benchmarks: Torino cumulative points (RSSSF reconstruction)', { skip: SKIP }, () => {
  const expectedTorino = { 38: [61, 88], 39: [63, 91], 40: [65, 94] };
  for (const [n, [p2, p3]] of Object.entries(expectedTorino)) {
    const t = cumulative(Number(n))[torinoIdxBench];
    assert.equal(t.p2, p2, `Torino 2W+D after ${n} matches`);
    assert.equal(t.p3, p3, `Torino 3W+D after ${n} matches`);
  }
});
test('1947-48 supplementary benchmarks: 21-club aggregate points (RSSSF reconstruction)', { skip: SKIP }, () => {
  const expectedAgg = { 38: [796, 1097], 39: [818, 1129], 40: [840, 1160] };
  for (const [n, [p2, p3]] of Object.entries(expectedAgg)) {
    const rows = cumulative(Number(n));
    assert.equal(rows.reduce((t, r) => t + r.p2, 0), p2, `aggregate 2W+D after ${n} matches`);
    assert.equal(rows.reduce((t, r) => t + r.p3, 0), p3, `aggregate 3W+D after ${n} matches`);
  }
});
test('1947-48 supplementary benchmarks: full-championship accounting at 40 matches', { skip: SKIP }, () => {
  assert.equal(season1947Bench.matches.length, 420);
  const decisive = season1947Bench.matches.filter(([, , , hg, ag]) => Number(hg) !== Number(ag)).length;
  const draws = season1947Bench.matches.filter(([, , , hg, ag]) => Number(hg) === Number(ag)).length;
  assert.equal(decisive, 320);
  assert.equal(draws, 100);
  assert.equal(decisive + draws, 420);
  // match-earned totals: 2 points per match historically, 3W+D standardized
  assert.equal(decisive * 2 + draws * 2, 840);
  assert.equal(decisive * 3 + draws * 2, 1160);
});
test('1947-48 supplementary benchmarks: Torino completed before the final scheduled date', { skip: SKIP }, () => {
  const dates = [...new Set(season1947Bench.matches.map((m) => m[0]))].sort();
  const torinoDates = [...new Set(season1947Bench.matches
    .filter((m) => m[1] === torinoIdxBench || m[2] === torinoIdxBench)
    .map((m) => m[0]))].sort();
  assert.equal(torinoDates.length, 40);
  assert.equal(torinoDates.at(-1), '1948-06-27',
    'Torino played its 40th match before the final scheduled date');
  const otherLast = dates.filter((d) => !torinoDates.includes(d)).at(-1);
  assert.equal(otherLast, '1948-07-04',
    'every other club played its 40th match on the final scheduled date');
});
