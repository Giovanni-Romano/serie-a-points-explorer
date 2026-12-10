// M5 §5: current-season updater compatibility with an ACTUALLY CHANGING
// snapshot, in an isolated copy. Synthetic but valid: appends one completed
// result (today's date) for a pairing not yet played among the current 20
// clubs. Asserts the current-season object changes as intended while all 94
// completed seasons, provenance metadata and the exclusion register stay
// byte-identical, and the five pages remain synchronized.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = require('node:path').resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm5-updater-'));
const pages = ['overview.html', 'analysis.html', 'data.html', 'early-season.html', 'boundaries.html'];
fs.mkdirSync(path.join(tmp, 'scripts'));
for (const p of pages) fs.copyFileSync(path.join(root, p), path.join(tmp, p));
fs.copyFileSync(path.join(root, 'scripts/update-embed.py'), path.join(tmp, 'scripts/update-embed.py'));

const extract = (p) => JSON.parse(fs.readFileSync(p, 'utf8')
  .match(/<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const before = {};
for (const p of pages) before[p] = extract(path.join(tmp, p));
const current = before['analysis.html'].seasons.find((s) => s.y === 2026);

// find an unplayed ordered pairing among the 20 clubs
const played = new Set(current.matches.map((m) => `${m[1]}-${m[2]}`));
let pair = null;
for (let h = 0; h < 20 && !pair; h++) for (let a = 0; a < 20; a++)
  if (h !== a && !played.has(`${h}-${a}`)) { pair = [h, a]; break; }
if (!pair) throw Error('no unplayed pairing found');
const today = new Date().toISOString().slice(0, 10);
const rows = [['date', 'home', 'away', 'ft_home', 'ft_away']];
for (const [date, h, a, hg, ag] of current.matches)
  rows.push([date, current.teams[h], current.teams[a], String(hg), String(ag)]);
rows.push([today, current.teams[pair[0]], current.teams[pair[1]], '2', '1']);
fs.writeFileSync(path.join(tmp, 'changed.csv'),
  rows.map((r) => r.join(',')).join('\n'));

execFileSync('python3', [path.join(tmp, 'scripts/update-embed.py'), path.join(tmp, 'changed.csv')],
  { cwd: tmp, stdio: 'inherit' });

const results = {};
for (const p of pages) {
  const after = extract(path.join(tmp, p));
  const own = before[p];
  const histBefore = own.seasons.filter((s) => s.y !== 2026);
  const histAfter = after.seasons.filter((s) => s.y !== 2026);
  const cur = after.seasons.find((s) => s.y === 2026);
  results[p] = {
    historyByteIdentical: JSON.stringify(histBefore) === JSON.stringify(histAfter),
    seasonCountAfter: after.seasons.length,
    currentSeasonChanged: JSON.stringify(cur) !== JSON.stringify(own.seasons.find((s) => s.y === 2026)),
    oneMatchAdded: cur.matches.length === current.matches.length + 1,
    addedResultCorrect: JSON.stringify(cur.matches.at(-1)) ===
      JSON.stringify([today, pair[0], pair[1], 2, 1]),
    retrievedUpdated: after.retrieved === today,
    sourcesIntact: JSON.stringify(after.sources) === JSON.stringify(own.sources),
    excludedIntact: JSON.stringify(after.excluded) === JSON.stringify(own.excluded),
  };
}
// synchronization: the four full-data pages must embed identical datasets
const full = ['overview.html', 'analysis.html', 'data.html', 'boundaries.html'];
results.synchronized = full.every((p) =>
  JSON.stringify(extract(path.join(tmp, p))) === JSON.stringify(extract(path.join(tmp, 'analysis.html'))));
results.earlySeasonSnapshotConsistent = (() => {
  const es = extract(path.join(tmp, 'early-season.html'));
  const ref = extract(path.join(tmp, 'analysis.html'));
  return JSON.stringify(es) === JSON.stringify({ retrieved: ref.retrieved,
    seasons: ref.seasons.filter((s) => s.y === 2026) });
})();
results.allPass = Object.entries(results).every(([p, r]) => p === 'synchronized' ||
  p === 'earlySeasonSnapshotConsistent' ? r === true :
  r.historyByteIdentical && r.currentSeasonChanged &&
  r.oneMatchAdded && r.addedResultCorrect && r.retrievedUpdated &&
  r.sourcesIntact && r.excludedIntact &&
  r.seasonCountAfter === (p === 'early-season.html' ? 1 : 95));
fs.writeFileSync(path.join(root, 'build/m6-fixes/updater-changed-snapshot.json'),
  JSON.stringify({ syntheticResult: { date: today, home: current.teams[pair[0]],
    away: current.teams[pair[1]], score: '2-1' }, results }, null, 1));
console.log(JSON.stringify({ allPass: results.allPass, synchronized: results.synchronized,
  earlySeasonSnapshotConsistent: results.earlySeasonSnapshotConsistent,
  analysis: results['analysis.html'] }, null, 1));
fs.rmSync(tmp, { recursive: true, force: true });