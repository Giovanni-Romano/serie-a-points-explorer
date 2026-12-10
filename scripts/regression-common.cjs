// Shared helpers for the historical-audit regression drivers (M6 corrective
// action, finding H3). These scripts make the M4/M5 statistical-comparison
// claims reproducible from the repository:
//
//   node scripts/regress-overview-impact.cjs      # M4 144-combo + M5 120-combo grids
//   node scripts/regress-boundaries.cjs           # 2,760-combination Boundaries regression
//   node scripts/regress-priors-early-season.cjs  # prior-calibration / early-season comparison
//   node scripts/regress-1947-benchmarks.cjs      # supplementary RSSSF numerical benchmarks
//   node scripts/test-updater-changed-snapshot.cjs# updater compatibility with a changing snapshot
//   node scripts/browser-validate.cjs             # headless-Chrome validation matrix
//
// The "before" side of every comparison is the PRE-INTEGRATION repository
// state, obtained reproducibly from the pinned pre-audit commit (default
// 0db670d) via `git show <ref>:<path>`; the "after" side is the working tree.
// No script fetches anything from the network (live fetching disabled).
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const EMBEDDED_PATTERN = /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/;

function sha256(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}
function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

// Read a file from a git ref (e.g. 0db670d) or from the working tree.
function sourceFile(ref, repoPath) {
  if (!ref || ref === 'worktree') {
    return fs.readFileSync(path.join(ROOT, repoPath), 'utf8');
  }
  return execFileSync('git', ['show', `${ref}:${repoPath}`],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function extractEmbedded(html) {
  const m = html.match(EMBEDDED_PATTERN);
  if (!m) throw Error('embedded-data script not found');
  return JSON.parse(m[1]);
}

// Load the site's statistical engine (common.js + prior-calibration.js +
// schedule.js [+ any extra modules]) into a sandbox wired to a dataset.
// apiNames lists the globals to export (must exist in the concatenated code).
function loadEngine(dataObj, { common, prior, schedule, extra = [], apiNames }) {
  const sandbox = { console: { log() {} }, Math, JSON, Number, Array, Object, Set, Map,
    Date, String, WeakMap, isNaN, isFinite, parseInt, parseFloat, Infinity, NaN, undefined,
    document: { getElementById: () => ({ textContent: JSON.stringify(dataObj), value: '0', innerHTML: '' }) } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const names = apiNames || ['buildTable', 'adjustedTable'];
  vm.runInContext([common, prior, schedule, ...extra].filter(Boolean).join('\n') +
    `\nthis.__api = { ${names.join(', ')} };`, sandbox);
  return sandbox.__api;
}

// Canonical "adjustment mode" points for a table row (mode 0: raw points;
// modes 1/2: raw + schedule correction).
function modePoints(club, mode) {
  return club.p + (mode ? club.correction : 0);
}

function sampleStats(values) {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))];
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length);
  return { n: v.length, mean: +mean.toFixed(4), sd: +sd.toFixed(4), min: v[0],
    q25: q(0.25), median: q(0.5), q75: q(0.75), max: v.at(-1) };
}

function tailShares(values, benchmark, eps) {
  const above = values.filter((x) => x > benchmark + eps).length;
  const equal = values.filter((x) => Math.abs(x - benchmark) <= eps).length;
  const below = values.filter((x) => x < benchmark - eps).length;
  const n = values.length;
  return { above: above / n, equal: equal / n, below: below / n };
}

module.exports = { ROOT, EMBEDDED_PATTERN, sha256, sha256File, sourceFile,
  extractEmbedded, loadEngine, modePoints, sampleStats, tailShares };