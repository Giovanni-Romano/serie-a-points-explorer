const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadManifest, applyCorrections, deriveCounts, FIELDS, MANIFEST_PATH } = require('../scripts/history-corrections.cjs');
const { loadRawCsv, parseCsv, TEAM_DISPLAY } = require('../scripts/build-history.cjs');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.join(ROOT, 'data', 'raw',
  'italy-37e5b702b25ef5aa9684cd97f181ada8841f67dd.csv');
const SKIP = fs.existsSync(INPUT)
  ? false : 'raw CSV not present locally (run: node scripts/fetch-raw-history.cjs)';
if (SKIP) console.log('skip: raw CSV not present locally — manifest-vs-raw tests are SKIPPED, not passing');

// --- raw-input independent ---------------------------------------------------

test('corrections manifest: schema, unique ids, complete source registry', () => {
  const m = loadManifest();
  assert.equal(m.schema, 'history-corrections/1');
  const ids = m.corrections.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'ids must be unique');
  assert.ok(Object.keys(m.sourceRegistry).length >= 30);
  for (const s of Object.values(m.sourceRegistry)) {
    assert.ok(s.url && s.retrieved && s.attribution);
  }
});

test('corrections manifest: approved scope (255 corrections, 8 recovered seasons)', () => {
  const m = loadManifest();
  assert.equal(m.corrections.length, 255);
  assert.deepEqual(m.recoveredSeasons, [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001]);
  const types = {};
  for (const c of m.corrections) types[c.type] = (types[c.type] || 0) + 1;
  assert.deepEqual(types, {
    redate: 200, reseason: 10, 'swap-home-away': 4, 'correct-score': 1, 'add-fixture': 40,
  });
});

test('corrections manifest: 1934-35 approved score correction (Alessandria-Roma 1-1 -> 1-6)', () => {
  const m = loadManifest();
  const sc = m.corrections.find((c) => c.type === 'correct-score');
  assert.ok(sc, 'the approved score correction must exist');
  assert.equal(sc.original.season, 1934);
  assert.equal(sc.original.date, '1935-01-06');
  assert.equal(sc.original.home, 'US Alessandria 1912');
  assert.equal(sc.original.away, 'AS Roma');
  // ONLY the away-goals field changes; date, home, away and hg are untouched.
  assert.equal(sc.original.hg, 1);
  assert.equal(sc.original.vg, 1);
  assert.equal(sc.corrected.date, sc.original.date);
  assert.equal(sc.corrected.home, sc.original.home);
  assert.equal(sc.corrected.away, sc.original.away);
  assert.equal(sc.corrected.hg, sc.original.hg);
  assert.equal(sc.corrected.vg, 6);
  const diff = FIELDS.filter((f) => sc.original[f] !== sc.corrected[f]);
  assert.deepEqual(diff, ['vg'], 'only vg may differ');
  assert.ok(sc.sources.includes('rsssf-1934-35') && sc.sources.includes('adamoli-1934-35') &&
    sc.sources.includes('almanaccogiallorosso-1934-35') && sc.sources.includes('bdfutbol-1934-35-match'));
});

test('corrections manifest: 1947-48 approved fixture-level calendar (M3 amendments)', () => {
  const m = loadManifest();
  const c = m.corrections;
  const find = (home, away) => c.filter((x) => x.type !== 'add-fixture' &&
    x.original.home === home && x.original.away === away && x.original.season === 1947);
  // Approved advances / postponements, expressed against the RAW dataset.
  const expect = [
    ['Atalanta', 'Lucchese', '1947-12-07', '1947-12-14'],
    ['Salernitana Calcio 1919', 'Genoa CFC', '1948-01-01', '1947-11-09'],
    ['Pro Patria', 'US Alessandria 1912', '1948-01-04', '1948-01-06'],
    ['Lucchese', 'Sampdoria', '1948-01-04', '1948-01-06'],
    ['US Alessandria 1912', 'Sampdoria', '1948-02-01', '1948-04-04'],
    ['Bologna FC', 'Lucchese', '1948-02-29', '1948-03-04'],
    ['Vicenza Calcio', 'US Alessandria 1912', '1948-02-29', '1948-03-11'],
  ];
  for (const [h, v, raw, actual] of expect) {
    const [x] = find(h, v);
    assert.ok(x, `${h} v ${v} must have a correction`);
    assert.equal(x.original.date, raw, `${h} v ${v}: original must be the raw date`);
    assert.equal(x.corrected.date, actual, `${h} v ${v}: corrected date`);
    assert.equal(x.corrected.hg, x.original.hg);
    assert.equal(x.corrected.vg, x.original.vg);
  }
  // MD30 fixture-specific calendar (raw label 1948-04-21 for the whole round).
  const md30 = [['Inter', 'US Livorno', '1948-04-15'], ['Atalanta', 'AC Milan', '1948-04-17'],
    ['Bologna FC', 'Vicenza Calcio', '1948-04-17'], ['ACF Fiorentina', 'AS Bari', '1948-04-17'],
    ['Lucchese', 'US Alessandria 1912', '1948-04-17'], ['Salernitana Calcio 1919', 'Torino FC', '1948-04-17'],
    ['Unione Triestina', 'Pro Patria', '1948-04-17'], ['Sampdoria', 'Genoa CFC', '1948-04-22']];
  for (const [h, v, actual] of md30) {
    const [x] = find(h, v);
    assert.ok(x, `MD30 ${h} v ${v} must have a correction`);
    assert.equal(x.original.date, '1948-04-21');
    assert.equal(x.corrected.date, actual);
  }
  // Juventus-Napoli and Roma-Lazio keep the raw 21/04 label: no correction.
  assert.equal(find('Juventus', 'SSC Napoli').length, 0);
  assert.equal(find('AS Roma', 'Lazio Roma').length, 0);
  // No same-date club clash under the approved MD30 calendar.
  const dates30 = {};
  for (const x of c) {
    if (x.type !== 'add-fixture' && x.original.season === 1947 && x.matchday === 30) {
      for (const t of [x.corrected.home, x.corrected.away]) {
        const k = `${x.corrected.date}|${t}`;
        assert.ok(!dates30[k], `club clash on ${k}`);
        dates30[k] = true;
      }
    }
  }
  // Documented disagreements are preserved on the two contested fixtures.
  const bl = find('Inter', 'US Livorno')[0];
  assert.ok(bl.uncertainty && /inter\.it/.test(bl.uncertainty) && /15 April/.test(bl.uncertainty));
  const bv = find('Bologna FC', 'Vicenza Calcio')[0];
  assert.ok(bv.uncertainty && /bolognafc\.it/.test(bv.uncertainty) && /17 April/.test(bv.uncertainty));
});

test('corrections manifest: the four approved swaps re-read scores as home/away', () => {
  const m = loadManifest();
  const swaps = m.corrections.filter((c) => c.type === 'swap-home-away');
  assert.equal(swaps.length, 4);
  for (const c of swaps) {
    assert.equal(c.corrected.hg, c.original.vg, `${c.id}: home goals must become away goals`);
    assert.equal(c.corrected.vg, c.original.hg, `${c.id}: away goals must become home goals`);
    assert.equal(c.corrected.date, c.original.date, `${c.id}: swaps keep the date`);
  }
  // Cagliari-Bologna: date retained, uncertainty documented.
  const cb = swaps.find((c) => c.id.startsWith('SWAP-1965') && c.corrected.home === 'Cagliari Calcio');
  assert.ok(cb);
  assert.equal(cb.corrected.date, '1966-01-23');
  assert.ok(cb.uncertainty && /Transfermarkt/.test(cb.uncertainty));
});

// --- raw-input dependent ------------------------------------------------------

test('corrections manifest: every original matches exactly one raw record', { skip: SKIP }, () => {
  const m = loadManifest();
  const rows = parseCsv(loadRawCsv());
  const seen = new Set();
  for (const c of m.corrections) {
    if (c.type === 'add-fixture') continue;
    const matches = rows.filter((r) => r.season === c.original.season && r.date === c.original.date &&
      r.home === c.original.home && r.away === c.original.away);
    assert.equal(matches.length, 1, `${c.id} must match exactly one raw row`);
    assert.equal(matches[0].hg, c.original.hg);
    assert.equal(matches[0].vg, c.original.vg);
    const k = `${c.original.season}|${c.original.date}|${c.original.home}|${c.original.away}`;
    assert.ok(!seen.has(k), `${c.id}: duplicate target record`);
    seen.add(k);
  }
});

test('corrections manifest: counts derive programmatically (215 records / 237 field mods / 40 added)', { skip: SKIP }, () => {
  const m = loadManifest();
  const counts = deriveCounts(parseCsv(loadRawCsv()), m);
  assert.equal(counts.problems.length, 0);
  assert.equal(counts.uniqueRecords, 215);
  // 200 date-only + 10 re-attributions x 2 + 4 swaps x 4 (all four swaps have
  // differing scores, so home, away, hg and vg all change) + 1 score correction
  // (away goals only).
  assert.equal(counts.fieldModifications, 200 + 10 * 2 + 4 * 4 + 1);
  assert.equal(counts.additions, 40);
  const per = counts.perSeason;
  assert.deepEqual(
    Object.fromEntries(Object.entries(per).map(([y, v]) => [y, [v.corrections, v.fieldModifications, v.additions]])),
    { 1934: [9, 9, 0], 1947: [225, 198, 40], 1952: [1, 4, 0], 1965: [2, 8, 0],
      1982: [8, 8, 0], 1991: [9, 9, 0], 2001: [1, 1, 0] });
});

test('regression: 1934-35 is a COMPLETE 16-team championship (no missing fixtures)', { skip: SKIP }, () => {
  const rows = parseCsv(loadRawCsv());
  const s34 = rows.filter((r) => r.season === 1934);
  const teams = new Set(s34.flatMap((r) => [r.home, r.away]));
  const pairs = new Set(s34.map((r) => `${r.home}|${r.away}`));
  assert.equal(teams.size, 16);
  assert.equal(s34.length, 16 * 15, 'raw records must already equal the 16-team format expectation');
  assert.equal(pairs.size, 16 * 15, 'all 240 ordered pairings must be distinct');
  // After the eight approved date corrections: complete double round-robin,
  // no same-date club clashes.
  const m = loadManifest();
  const { seasons } = applyCorrections(rows, m, (n) =>
    Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, n) ? TEAM_DISPLAY[n] : n);
  const s34c = seasons.find((s) => s.y === 1934);
  assert.equal(new Set(s34c.matches.map(([, h, a]) => `${h}|${a}`)).size, 240);
  const byDate = {};
  for (const [d, h, a] of s34c.matches) (byDate[d] = byDate[d] || []).push([h, a]);
  for (const [, list] of Object.entries(byDate)) {
    const c = {};
    for (const [h, a] of list) { c[h] = (c[h] || 0) + 1; c[a] = (c[a] || 0) + 1; }
    assert.ok(Object.values(c).every((n) => n === 1));
  }
});

test('regression: Pro Patria-Novara — the 21/12/1952 leg is UNTOUCHED, only 03/05/1953 is swapped', { skip: SKIP }, () => {
  const rows = parseCsv(loadRawCsv());
  const m = loadManifest();
  // Manifest: exactly one Novara/Pro Patria correction, on the 03/05/1953 record.
  const np = m.corrections.filter((c) => c.original &&
    [c.original.home, c.original.away].sort().join('|') === 'Novara Calcio|Pro Patria');
  assert.equal(np.length, 1);
  const c = np[0];
  assert.equal(c.type, 'swap-home-away');
  assert.equal(c.original.date, '1953-05-03');
  assert.deepEqual([c.original.home, c.original.hg, c.original.vg], ['Novara Calcio', 3, 2]);
  assert.deepEqual([c.corrected.home, c.corrected.away, c.corrected.hg, c.corrected.vg],
    ['Pro Patria', 'Novara Calcio', 2, 3]);
  // The 21/12/1952 record must remain exactly as in the raw CSV after applying
  // the manifest.
  const { seasons } = applyCorrections(rows, m, (n) =>
    Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, n) ? TEAM_DISPLAY[n] : n);
  const s52 = seasons.find((s) => s.y === 1952);
  const name = (i) => s52.teams[i];
  const legs = s52.matches
    .filter(([, h, a]) => { const [x, y] = [name(h), name(a)].sort(); return x === 'Novara Calcio' && y === 'Pro Patria'; })
    .map(([d, h, a, hg, vg]) => `${d}:${name(h)} ${hg}-${vg} ${name(a)}`).sort();
  assert.deepEqual(legs, [
    '1952-12-21:Novara Calcio 2-2 Pro Patria', // untouched first leg
    '1953-05-03:Pro Patria 2-3 Novara Calcio', // corrected return leg
  ]);
});

test('corrected archive: expected shapes, no clashes, no duplicate pairings', { skip: SKIP }, () => {
  const m = loadManifest();
  const { seasons } = applyCorrections(parseCsv(loadRawCsv()), m, (n) =>
    Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, n) ? TEAM_DISPLAY[n] : n);
  const shape = { 1934: [240, 16], 1946: [380, 20], 1947: [420, 21], 1952: [306, 18],
    1965: [306, 18], 1982: [240, 16], 1991: [306, 18], 2001: [306, 18] };
  for (const s of seasons) {
    if (!shape[s.y]) continue;
    assert.deepEqual([s.matches.length, s.teams.length], shape[s.y], `season ${s.y}`);
    const seen = new Set();
    const byDate = {};
    for (const [date, h, a] of s.matches) {
      assert.ok(!seen.has(`${h}|${a}`), `season ${s.y}: duplicate pairing ${h}|${a}`);
      seen.add(`${h}|${a}`);
      (byDate[date] = byDate[date] || []).push([h, a]);
    }
    for (const [date, list] of Object.entries(byDate)) {
      const c = {};
      for (const [h, a] of list) { c[h] = (c[h] || 0) + 1; c[a] = (c[a] || 0) + 1; }
      assert.ok(Object.values(c).every((n) => n === 1), `season ${s.y}: club clash on ${date}`);
    }
  }
  // 1947-48 recovered: 21 teams x 20 = 420 ordered pairs, matchdays 39-42 present.
  const s47 = seasons.find((s) => s.y === 1947);
  assert.equal(new Set(s47.matches.map(([d, h, a]) => `${h}|${a}`)).size, 420);
  assert.ok(s47.matches.some(([d]) => d === '1948-06-13'));
  assert.ok(s47.matches.some(([d]) => d === '1948-07-04'));
  // 1945-46 (official exceptional multi-phase format) is not touched by the
  // manifest and remains in its raw state in the corrected archive (Milestone 2
  // will re-derive the exclusion register).
  assert.ok(!m.corrections.some((c) => (c.original ? c.original.season : c.corrected.season) === 1945));
  const s45 = seasons.find((s) => s.y === 1945);
  assert.equal(s45.matches.length, 348);
});

test('generator: re-running reproduces the committed manifest byte-for-byte', { skip: SKIP }, () => {
  const gen = require('../scripts/build-corrections.cjs');
  const onDisk = fs.readFileSync(MANIFEST_PATH, 'utf8');
  const rebuilt = JSON.stringify(gen.manifest, null, 2) + '\n';
  assert.equal(rebuilt, onDisk, 'committed manifest must equal the deterministic generator output');
});

test('fetch script: verifies checksums and rejects an unexpected input version', { skip: SKIP }, () => {
  const good = fs.readFileSync(INPUT, 'utf8');
  const tmpGood = path.join(ROOT, 'build', 'history', 'fetch-check-good.csv');
  const tmpBad = path.join(ROOT, 'build', 'history', 'fetch-check-bad.csv');
  fs.mkdirSync(path.dirname(tmpGood), { recursive: true });
  fs.writeFileSync(tmpGood, good);
  fs.writeFileSync(tmpBad, good.replace('1947-09-21', '1947-09-28'));
  try {
    // A tampered copy must be rejected with a checksum error (exit 1).
    try {
      execFileSync('node', ['scripts/fetch-raw-history.cjs', '--from', tmpBad],
        { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
      assert.fail('tampered input must be rejected');
    } catch (e) {
      const out = (e.stdout || '') + (e.stderr || '');
      assert.match(out, /does not match the pinned/);
    }
    // The genuine copy must verify (already-installed path reports success).
    const ok = execFileSync('node', ['scripts/fetch-raw-history.cjs', '--from', tmpGood],
      { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
    assert.match(ok.stdout || ok, /verified: sha256/);
  } finally {
    fs.rmSync(tmpGood, { force: true });
    fs.rmSync(tmpBad, { force: true });
  }
});

test('manifest: every correction id follows the documented TYPE-season-nnn convention and is unique', () => {
  const m = loadManifest();
  const list = m.corrections;
  const re = /^(REDATE|RESEASON|SWAP|ADD|SCORE)-\d{4}-\d{3}$/;
  const ids = new Set();
  for (const c of list) {
    assert.match(c.id, re, `id ${c.id} for type ${c.type}`);
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`);
    ids.add(c.id);
  }
  assert.equal(ids.size, list.length);
});

test('build-history: a missing raw input produces an explicit, informative error', () => {
  assert.throws(() => loadRawCsv(path.join(ROOT, 'data', 'raw', 'definitely-missing.csv')),
    /fetch-raw-history\.cjs/);
});
