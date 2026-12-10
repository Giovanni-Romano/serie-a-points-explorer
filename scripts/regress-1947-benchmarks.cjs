// Supplementary 1947-48 numerical regression benchmarks (H3): an independent
// RSSSF reconstruction (https://www.rsssf.org/tablesi/ital48.html, Dot's
// transcription) verified against the corrected archive and the statistical
// engine. No network access: the reference values below are pinned verbatim.
// Usage: node scripts/regress-1947-benchmarks.cjs
// Convention: "matches actually played" per club (not scheduled rounds);
// raw points only (schedule adjustment disabled).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = require('node:path').resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'analysis.html'), 'utf8')
  .match(/<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const common = fs.readFileSync(path.join(root, 'src/common.js'), 'utf8');
const prior = fs.readFileSync(path.join(root, 'src/prior-calibration.js'), 'utf8');
const sched = fs.readFileSync(path.join(root, 'src/schedule.js'), 'utf8');
const sb = { console, Math, JSON, Number, Array, Object, Set, Map, Date, String, WeakMap,
  isNaN, isFinite, parseInt, parseFloat, Infinity, NaN, undefined,
  document: { getElementById: () => ({ textContent: JSON.stringify(data), value: '0', innerHTML: '' }) } };
sb.window = sb;
vm.createContext(sb);
vm.runInContext(common + '\n' + prior + '\n' + sched +
  '\nthis.__api = { buildTable, adjustedTable };', sb);

const season = data.seasons.find((s) => s.y === 1947);
const out = { season: '1947-48', clubs: season.teams.length, totalFixtures: season.matches.length };
const pointsOf = (table) => table.map((c) => c.p);
const torino = (table) => table.find((c) => /torino/i.test(c.name));

// Torino cumulative points at matches actually played 38/39/40 (raw).
out.torino = {};
for (const n of [38, 39, 40]) {
  const table = sb.__api.buildTable(season, n);
  const t = torino(table);
  out.torino[n] = {
    standardized3W: t.p,
    historical2W: t.w * 2 + t.d,
    played: t.w + t.d + t.l,
    name: t.name,
  };
}

// Aggregates across all 21 clubs after each club's first n matches.
out.aggregates = {};
for (const n of [38, 39, 40]) {
  const table = sb.__api.buildTable(season, n);
  const sum = (key) => table.reduce((a, c) => a + c[key], 0);
  out.aggregates[n] = {
    standardized3W: sum('p'),
    historical2W: sum('w') * 2 + sum('d'),
    wins: sum('w'), draws: sum('d'), losses: sum('l'),
    decisive: sum('w') + sum('l'),
  };
}
// Full-championship accounting at n=40 (per-fixture counts: each fixture
// contributes exactly one decisive-or-drawn result; per-club tallies are 2x).
const f = out.aggregates[40];
out.accounting = {
  fixtures: season.matches.length,
  decisive: f.decisive / 2, draws: f.draws / 2,
  matchEarned2W: f.historical2W, standardized3W: f.standardized3W,
  fixturesOk: season.matches.length === 420,
  decisivePlusDraws: f.decisive / 2 + f.draws / 2,
};
// Scheduled rounds vs matches actually played: the archive stores playing
// dates (no round numbers). Torino completed its 40 matches on 1948-06-27,
// earlier than every other club (all others on 1948-07-04).
const dates = [...new Set(season.matches.map((m) => m[0]))].sort();
const ti = season.teams.indexOf('Torino');
const torinoMatches = season.matches.filter((m) => m[1] === ti || m[2] === ti);
const torinoDates = [...new Set(torinoMatches.map((m) => m[0]))].sort();
out.roundsVsMatches = {
  scheduledDatesInSeason: dates.length,
  distinctDatesTorinoPlayed: torinoDates.length,
  torinoFixtures: torinoMatches.length,
  torinoLastMatchDate: torinoDates.at(-1),
  otherClubsLastMatchDate: dates.filter((d) => !torinoDates.includes(d)).at(-1),
  engineCountsMatchesPlayed: true,
};
out.benchmarks = {
  torino38: { expected2W: 61, expected3W: 88 }, torino39: { expected2W: 63, expected3W: 91 },
  torino40: { expected2W: 65, expected3W: 94 },
  agg38: { expected2W: 796, expected3W: 1097 }, agg39: { expected2W: 818, expected3W: 1129 },
  agg40: { expected2W: 840, expected3W: 1160 },
  accounting: { fixtures: 420, decisive: 320, draws: 100, matchEarned2W: 840, standardized3W: 1160 },
};
out.pass = [];
const check = (label, got, want) => out.pass.push({ label, got, want, ok: got === want });
check('torino 2W@38', out.torino[38].historical2W, 61);
check('torino 3W@38', out.torino[38].standardized3W, 88);
check('torino 2W@39', out.torino[39].historical2W, 63);
check('torino 3W@39', out.torino[39].standardized3W, 91);
check('torino 2W@40', out.torino[40].historical2W, 65);
check('torino 3W@40', out.torino[40].standardized3W, 94);
for (const [n, e2, e3] of [[38, 796, 1097], [39, 818, 1129], [40, 840, 1160]]) {
  check(`aggregate 2W@${n}`, out.aggregates[n].historical2W, e2);
  check(`aggregate 3W@${n}`, out.aggregates[n].standardized3W, e3);
}
check('fixtures', season.matches.length, 420);
check('decisive', out.accounting.decisive, 320);
check('draws', out.accounting.draws, 100);
check('decisive+draws', out.accounting.decisivePlusDraws, 420);
check('match-earned 2W total', f.historical2W, 840);
check('standardized 3W total', f.standardized3W, 1160);
check('torino 40th before others', out.roundsVsMatches.torinoLastMatchDate, '1948-06-27');
check('others 40th on final date', out.roundsVsMatches.otherClubsLastMatchDate, '1948-07-04');
fs.mkdirSync(path.join(root, 'build/m6-fixes'), { recursive: true });
fs.writeFileSync(path.join(root, 'build/m6-fixes/dot-benchmarks-1947.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ torino: out.torino, aggregates: out.aggregates,
  accounting: out.accounting, roundsVsMatches: out.roundsVsMatches,
  failures: out.pass.filter((p) => !p.ok) }, null, 1));