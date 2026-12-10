#!/usr/bin/env node
// Historical archive builder — Milestone 0 baseline (see PLAN-historical-data-audit.md).
//
// Reproduces the engsoccerdata seasons embedded in the website from the pinned
// raw CSV, without touching any website file. Recovery corrections are NOT
// applied here (Milestone 2); this is the pre-correction baseline. Output is
// written to build/ (ignored by git) and must be byte-identical across runs.
//
// Usage:
//   node scripts/build-history.cjs --input <csv> --output <json> [--verify]
//       Baseline reproduction (Milestone 0): rebuilds the embedded
//       engsoccerdata archive exactly, without corrections. --verify compares
//       against the embedded reference in overview.html.
//   node scripts/build-history.cjs --corrected [--manifest <json>] [--output <json>]
//       Corrected archive (Milestone 2): applies data/history-corrections.json,
//       validates every included season strictly (hard failure on any unexpected
//       anomaly), classifies the intentional 1945-46 exclusion and the wartime
//       absences (1943-44, 1944-45), asserts the record-accounting identity and
//       verifies that all previously included seasons are unchanged. Output is
//       written only to build/history/ (ignored by git).
//
// Both modes are deterministic, idempotent and fully offline once the pinned
// raw input has been acquired with scripts/fetch-raw-history.cjs. The raw input
// is checksum-verified on every load, so an already-corrected dataset can never
// be mistaken for the original raw input.
//
// Raw input: bit-identical copy of jalapic/engsoccerdata data-raw/italy.csv at
// the blob pinned in the pages (git blob 37e5b702b25ef5aa9684cd97f181ada8841f67dd;
// sha256 bd844da8e5e9196b4207d07afdb160e4c2d10a6d500af5dfb06d4688c476680b).
// Kept out of version control until redistribution terms are confirmed.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  applyCorrections, loadManifest, MANIFEST_PATH,
} = require('./history-corrections.cjs');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_INPUT = path.join(ROOT, 'data', 'raw',
  'italy-37e5b702b25ef5aa9684cd97f181ada8841f67dd.csv');
const DEFAULT_OUTPUT = path.join(ROOT, 'build', 'history', 'baseline.json');
const REFERENCE_PAGE = path.join(ROOT, 'overview.html');

// Display names for engsoccerdata club names, derived from the pinned blob and
// the embedded archive (85 seasons, zero conflicts). Identical to the CANON map
// used by scripts/update-embed.py for every shared name. Unlisted names pass
// through unchanged; an unknown name therefore fails equivalence loudly rather
// than silently mismatching.
const TEAM_DISPLAY = {
  'A.C.R. Messina': 'Messina', 'AC Milan': 'Milan', 'AC Monza': 'Monza',
  'AC Venezia': 'Venezia', 'ACF Fiorentina': 'Fiorentina', 'AS Livorno': 'Livorno',
  'AS Roma': 'Roma', 'Bologna FC': 'Bologna', 'Cagliari Calcio': 'Cagliari',
  'Como Calcio': 'Como', 'FC Messina': 'Messina', 'Frosinone Calcio': 'Frosinone',
  'Genoa CFC': 'Genoa', 'Genova 1893 Circolo del Calcio': 'Genoa',
  'Lanerossi Vicenza': 'Vicenza', 'Lazio Roma': 'Lazio', 'Parma AC': 'Parma',
  'Parma FC': 'Parma', 'Pisa SC': 'Pisa', 'SSC Napoli': 'Napoli',
  'Salernitana Calcio 1919': 'Salernitana', 'Salernitana Sport': 'Salernitana',
  'Sassuolo Calcio': 'Sassuolo', 'Torino FC': 'Torino', 'US Cremonese': 'Cremonese',
  'US Lecce': 'Lecce', 'US Livorno': 'Livorno', 'Udinese Calcio': 'Udinese',
  'Vicenza Calcio': 'Vicenza',
};

// The exclusion register reproduced by validateSeason(). Any season whose
// computed anomalies are not exactly listed here fails the build: unexpected
// validation problems are reported, never silently excluded.
const KNOWN_EXCLUSIONS = {
  1934: ['a club appears more than once on a date'],
  // 1945-46 was an OFFICIAL championship, played as an exceptional multi-stage
  // competition (two grouped rounds). It is excluded from the single-table
  // round-robin methodology, not because it was missing or incomplete.
  1945: ['official multi-stage championship (grouped rounds), incompatible with the single-table methodology',
    '348 fixtures; expected 600 for 25 teams',
    'duplicate directed home/away pairings', 'a club appears more than once on a date'],
  1946: ['370 fixtures; expected 380 for 20 teams'],
  1947: ['390 fixtures; expected 506 for 23 teams', 'duplicate directed home/away pairings'],
  1952: ['duplicate directed home/away pairings'],
  1965: ['duplicate directed home/away pairings'],
  1982: ['a club appears more than once on a date'],
  1991: ['a club appears more than once on a date'],
  2001: ['a club appears more than once on a date'],
};

function displayName(raw) {
  return Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, raw) ? TEAM_DISPLAY[raw] : raw;
}

// Raw input provenance: bit-identical copy of jalapic/engsoccerdata
// data-raw/italy.csv at the blob pinned in the pages. The file is kept out of
// version control until redistribution terms are confirmed; acquire it with
// scripts/fetch-raw-history.cjs (verifies both checksums below).
const PINNED_RAW_INPUT = {
  repository: 'jalapic/engsoccerdata',
  file: 'data-raw/italy.csv',
  gitBlob: '37e5b702b25ef5aa9684cd97f181ada8841f67dd',
  sha256: 'bd844da8e5e9196b4207d07afdb160e4c2d10a6d500af5dfb06d4688c476680b',
};

// Git object hash of the raw input (sha1 over the "blob <len>\0" header plus
// content) — the exact identifier pinned in the embedded pages.
function gitBlobSha1(text) {
  const buf = Buffer.from(text, 'utf8');
  const h = crypto.createHash('sha1');
  h.update(`blob ${buf.length}\0`);
  h.update(buf);
  return h.digest('hex');
}

// Reject unexpected input versions: both the git blob hash and the sha256 must
// match the pinned values exactly.
function verifyRawInput(csvText) {
  const blob = gitBlobSha1(csvText);
  const sha256 = crypto.createHash('sha256').update(csvText).digest('hex');
  if (blob !== PINNED_RAW_INPUT.gitBlob || sha256 !== PINNED_RAW_INPUT.sha256) {
    throw new Error('Raw input does not match the pinned engsoccerdata version\n' +
      `  expected git blob ${PINNED_RAW_INPUT.gitBlob}, got ${blob}\n` +
      `  expected sha256      ${PINNED_RAW_INPUT.sha256}, got ${sha256}\n` +
      '  Re-acquire the pinned file: node scripts/fetch-raw-history.cjs');
  }
  return { gitBlob: blob, sha256 };
}

// Load the raw CSV from its documented location, with an explicit, informative
// error when it is not present (it is intentionally untracked).
function loadRawCsv(inputPath = DEFAULT_INPUT) {
  let text;
  try {
    text = fs.readFileSync(inputPath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error(
        `Raw historical input not found: ${inputPath}\n` +
        `  The pinned ${PINNED_RAW_INPUT.repository} CSV (${PINNED_RAW_INPUT.file}, git blob\n` +
        `  ${PINNED_RAW_INPUT.gitBlob.slice(0, 12)}…) is kept untracked for licensing reasons.\n` +
        '  Acquire it once with:  node scripts/fetch-raw-history.cjs\n' +
        '  (subsequent builds do not need internet access)');
    }
    throw err;
  }
  verifyRawInput(text);
  return text;
}

function parseCsv(text) {
  const lines = text.trim().split('\n');
  const header = lines[0].split(',').map((s) => s.replace(/^"|"$/g, ''));
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  return lines.slice(1).map((line) => {
    const cells = [];
    let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { quoted = !quoted; continue; }
      if (ch === ',' && !quoted) { cells.push(cur); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur);
    return {
      date: cells[idx.Date], season: +cells[idx.Season],
      home: cells[idx.home], away: cells[idx.visitor],
      hg: +cells[idx.hgoal], vg: +cells[idx.vgoal], tier: cells[idx.tier],
    };
  }).filter((r) => r.tier === '1'); // tier 1 = Serie A only
}

function validateSeason(season, matches) {
  const clubs = new Set();
  matches.forEach((m) => { clubs.add(m.home); clubs.add(m.away); });
  const n = clubs.size;
  const expected = n * (n - 1);
  const reasons = [];
  // 1945-46: an OFFICIAL championship played as an exceptional multi-stage
  // competition (two grouped rounds), not a wartime suspension — 1943-44 and
  // 1944-45 were simply not held. The detected roster far exceeds any real
  // single-division roster (1945-46 groups produce 25 detected names); the
  // 23-name detection in 1947-48 is a different defect (two phantom names from
  // the misfiled make-up round) and must not trigger this reason.
  if (n >= 24 && season <= 1947) reasons.push('official multi-stage championship (grouped rounds), incompatible with the single-table methodology');
  if (matches.length !== expected) {
    reasons.push(`${matches.length} fixtures; expected ${expected} for ${n} teams`);
  }
  const seen = new Set();
  let dup = false;
  for (const m of matches) {
    const k = m.home + '|' + m.away;
    if (seen.has(k)) dup = true;
    seen.add(k);
  }
  if (dup) reasons.push('duplicate directed home/away pairings');
  const byDate = {};
  for (const m of matches) (byDate[m.date] = byDate[m.date] || []).push(m);
  let clash = false;
  for (const list of Object.values(byDate)) {
    const c = {};
    for (const m of list) { c[m.home] = (c[m.home] || 0) + 1; c[m.away] = (c[m.away] || 0) + 1; }
    if (Object.values(c).some((v) => v > 1)) clash = true;
  }
  if (clash) reasons.push('a club appears more than once on a date');
  return reasons;
}

function buildBaseline(csvText) {
  const rows = parseCsv(csvText);
  const bySeason = new Map();
  for (const r of rows) {
    if (!bySeason.has(r.season)) bySeason.set(r.season, []);
    bySeason.get(r.season).push(r);
  }
  const years = [...bySeason.keys()].sort((a, b) => a - b);
  const seasons = [];
  const excluded = [];
  for (const y of years) {
    const rs = bySeason.get(y);
    const names = [...new Set(rs.flatMap((r) => [r.home, r.away]))].sort();
    const idx = new Map(names.map((n, i) => [n, i]));
    const teams = names.map(displayName);
    const matches = rs.map((r) => [r.date, idx.get(r.home), idx.get(r.away), r.hg, r.vg])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
    const reasons = validateSeason(y, rs);
    if (reasons.length) {
      const known = KNOWN_EXCLUSIONS[y];
      if (!known || JSON.stringify(known) !== JSON.stringify(reasons)) {
        throw new Error(`Unexpected validation anomalies for season ${y}: ` +
          JSON.stringify(reasons) + ' (expected ' + JSON.stringify(known || null) + ')');
      }
      excluded.push({ year: y, reasons });
      continue;
    }
    seasons.push({ y, teams, matches, source: 'engsoccerdata' });
  }
  return { seasons, excluded, rowCount: rows.length };
}

// Strict per-season validation for the corrected archive. Every included
// season must be a complete double round-robin with valid dates and scores, no
// same-date club clashes and canonical (date, home index) ordering. Any problem
// is reported as a list; the caller decides whether it is a hard failure.
function validateSeasonStrict(y, rows) {
  const problems = [];
  const names = [...new Set(rows.flatMap((r) => [r.home, r.away]))].sort();
  const n = names.length;
  const idx = new Map(names.map((nm, i) => [nm, i]));
  if (rows.length !== n * (n - 1)) {
    problems.push(`${rows.length} fixtures; expected ${n * (n - 1)} for ${n} teams`);
  }
  const pairCount = new Map();
  for (const r of rows) {
    const k = `${r.home}|${r.away}`;
    pairCount.set(k, (pairCount.get(k) || 0) + 1);
  }
  const dupPairs = [...pairCount.entries()].filter(([, c]) => c > 1);
  if (dupPairs.length) {
    problems.push('duplicate directed pairings: ' + dupPairs.map(([k]) => k).join(', '));
  }
  if (pairCount.size !== n * (n - 1)) {
    problems.push(`${pairCount.size} distinct directed pairings; expected ${n * (n - 1)}`);
  }
  const per = {};
  for (const r of rows) { per[r.home] = (per[r.home] || 0) + 1; per[r.away] = (per[r.away] || 0) + 1; }
  const badPer = Object.entries(per).filter(([, c]) => c !== 2 * (n - 1));
  if (badPer.length) {
    problems.push(`matches per team != ${2 * (n - 1)}: ` +
      badPer.map(([t, c]) => `${t}=${c}`).join(', '));
  }
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const r of rows) {
    if (!Number.isInteger(r.hg) || r.hg < 0 || !Number.isInteger(r.vg) || r.vg < 0) {
      problems.push(`invalid score ${r.hg}-${r.vg}: ${r.home} v ${r.away} on ${r.date}`);
    }
    if (!dateRe.test(r.date) || Number.isNaN(Date.parse(r.date))) {
      problems.push(`invalid date ${r.date}: ${r.home} v ${r.away}`);
    }
  }
  const byDate = {};
  for (const r of rows) (byDate[r.date] = byDate[r.date] || []).push(r);
  for (const [d, list] of Object.entries(byDate)) {
    const c = {};
    for (const r of list) { c[r.home] = (c[r.home] || 0) + 1; c[r.away] = (c[r.away] || 0) + 1; }
    const clash = Object.entries(c).filter(([, v]) => v > 1);
    if (clash.length) {
      problems.push(`club appears more than once on ${d}: ${clash.map(([t]) => t).join(', ')}`);
    }
  }
  // (date, home index) must be a unique key: it is the total ordering used for
  // the canonical chronological fixture order, so uniqueness guarantees that
  // the derived ordering is deterministic.
  const orderKeys = new Set();
  for (const r of rows) {
    const k = `${r.date}|${idx.get(r.home)}`;
    if (orderKeys.has(k)) problems.push(`ambiguous fixture ordering key on ${r.date} for ${r.home}`);
    orderKeys.add(k);
  }
  return problems;
}

// Build the corrected archive from the raw CSV and the approved manifest.
// - Recovered seasons must pass strict validation (hard failure otherwise).
// - Seasons failing validation are excluded ONLY if their baseline reasons
//   match the intentional exclusion register exactly (1945-46); anything else
//   is a hard failure.
// - Calendar years inside the span with zero records are reported separately
//   as wartime absences (1943-44 and 1944-45: no championship played).
// - The record-accounting identity is asserted:
//   raw records + added fixtures == included + intentionally excluded.
function buildCorrected(csvText, manifest) {
  const rows = parseCsv(csvText);
  const { seasons, correctedRows, recovered } = applyCorrections(rows, manifest, displayName);
  const included = [];
  const excluded = [];
  for (const s of seasons) {
    const rs = correctedRows.get(s.y);
    const problems = validateSeasonStrict(s.y, rs);
    if (recovered.has(s.y)) {
      if (problems.length) {
        throw new Error(`Recovered season ${s.y} failed strict validation:\n  - ` +
          problems.join('\n  - '));
      }
      included.push(s);
      continue;
    }
    if (!problems.length) {
      // Canonical chronological fixture ordering of the derived match array.
      for (let i = 1; i < s.matches.length; i++) {
        const [d0, h0] = s.matches[i - 1];
        const [d1, h1] = s.matches[i];
        if (d0 > d1 || (d0 === d1 && h0 > h1)) {
          throw new Error(`Season ${s.y}: fixtures are not in the canonical (date, home index) order`);
        }
      }
      included.push(s);
      continue;
    }
    const baselineReasons = validateSeason(s.y, rs);
    const known = KNOWN_EXCLUSIONS[s.y];
    if (known && JSON.stringify(known) === JSON.stringify(baselineReasons)) {
      excluded.push({ year: s.y, reasons: baselineReasons });
      continue;
    }
    throw new Error(`Season ${s.y} failed validation after corrections ` +
      `(not covered by the intentional exclusion register):\n  - ` +
      problems.join('\n  - '));
  }
  const spanYears = [...correctedRows.keys()].sort((a, b) => a - b);
  const wartimeAbsences = [];
  for (let y = spanYears[0]; y <= spanYears[spanYears.length - 1]; y++) {
    if (!correctedRows.has(y)) wartimeAbsences.push(y);
  }
  const additions = manifest.corrections.filter((c) => c.type === 'add-fixture').length;
  const includedFixtures = included.reduce((t, s) => t + s.matches.length, 0);
  const excludedFixtures = excluded.reduce((t, e) => t + correctedRows.get(e.year).length, 0);
  const accounting = {
    rawRecords: rows.length,
    addedFixtures: additions,
    correctedRecords: rows.length + additions,
    includedSeasons: included.length,
    includedFixtures,
    intentionallyExcludedSeasons: excluded.map((e) => e.year),
    intentionallyExcludedFixtures: excludedFixtures,
    wartimeAbsences,
    identity: `${rows.length} raw + ${additions} added = ${includedFixtures} included + ${excludedFixtures} excluded`,
  };
  if (rows.length + additions !== includedFixtures + excludedFixtures) {
    throw new Error('Record-accounting identity violated: ' + accounting.identity);
  }
  return { seasons: included, excluded, wartimeAbsences, accounting };
}

// Programmatic difference summary between the baseline and corrected archives.
// All 85 previously included seasons must be identical in every field; only
// the eight recovered seasons may be added and only the 1945-46 entry may
// remain in the exclusion register.
function diffAgainstBaseline(baseline, correctedBuild) {
  const baseByYear = new Map(baseline.seasons.map((s) => [s.y, s]));
  const corrByYear = new Map(correctedBuild.seasons.map((s) => [s.y, s]));
  const identical = [];
  const changed = [];
  const added = [];
  const removed = [];
  for (const [y, s] of baseByYear) {
    const c = corrByYear.get(y);
    if (!c) { removed.push(y); continue; }
    if (JSON.stringify(s) === JSON.stringify(c)) identical.push(y); else changed.push(y);
  }
  for (const y of corrByYear.keys()) if (!baseByYear.has(y)) added.push(y);
  const recoveredExpected = [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001];
  return {
    previouslyIncludedSeasons: baseByYear.size,
    identicalSeasons: identical.sort((a, b) => a - b),
    changedSeasons: changed.sort((a, b) => a - b),
    addedSeasons: added.sort((a, b) => a - b),
    removedSeasons: removed.sort((a, b) => a - b),
    excludedRegisterBefore: baseline.excluded.map((e) => e.year),
    excludedRegisterAfter: correctedBuild.excluded.map((e) => e.year),
    allPreviouslyIncludedIdentical: changed.length === 0 && removed.length === 0,
    recoveredSeasonsAsExpected:
      JSON.stringify(added.sort((a, b) => a - b)) === JSON.stringify(recoveredExpected),
    exclusionRegisterAsExpected:
      JSON.stringify(correctedBuild.excluded.map((e) => e.year)) === JSON.stringify([1945]),
  };
}

function loadReference() {
  const html = fs.readFileSync(REFERENCE_PAGE, 'utf8');
  const m = html.match(/<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/);
  const data = JSON.parse(m[1]);
  return {
    seasons: data.seasons.filter((s) => s.source === 'engsoccerdata'),
    excluded: data.excluded,
    all: data,
  };
}

module.exports = {
  parseCsv, buildBaseline, loadReference, TEAM_DISPLAY, KNOWN_EXCLUSIONS,
  PINNED_RAW_INPUT, gitBlobSha1, verifyRawInput, loadRawCsv,
  validateSeasonStrict, buildCorrected, diffAgainstBaseline,
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = (flag, def) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : def;
  };
  const input = get('--input', DEFAULT_INPUT);
  const verify = args.includes('--verify');

  if (args.includes('--corrected')) {
    // Corrected archive (Milestone 2). Applies the approved corrections
    // manifest, validates every included season strictly, classifies the
    // intentional 1945-46 exclusion and the wartime absences, asserts the
    // record-accounting identity and diff-checks against the baseline.
    const manifestPath = get('--manifest', MANIFEST_PATH);
    const output = get('--output', path.join(ROOT, 'build', 'history', 'corrected.json'));
    const csv = loadRawCsv(input);
    const manifest = loadManifest(manifestPath);
    const build = buildCorrected(csv, manifest);
    const baseline = buildBaseline(csv);
    const diff = diffAgainstBaseline(baseline, build);
    if (!diff.allPreviouslyIncludedIdentical) {
      throw new Error('Corrected archive changed previously included seasons: ' +
        JSON.stringify({ changed: diff.changedSeasons, removed: diff.removedSeasons }));
    }
    if (!diff.recoveredSeasonsAsExpected) {
      throw new Error('Recovered seasons differ from the approved set: ' +
        JSON.stringify(diff.addedSeasons));
    }
    if (!diff.exclusionRegisterAsExpected) {
      throw new Error('Corrected exclusion register differs from the approved one: ' +
        JSON.stringify(diff.excludedRegisterAfter));
    }
    const result = {
      generatedFrom: { file: path.relative(ROOT, input), sha256: PINNED_RAW_INPUT.sha256, tier: '1 (Serie A)' },
      manifest: path.relative(ROOT, manifestPath),
      seasons: build.seasons,
      excluded: build.excluded,
      wartimeAbsences: build.wartimeAbsences,
      accounting: build.accounting,
      differenceSummary: diff,
    };
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(result));
    console.log(`corrected archive: ${build.seasons.length} included seasons, ` +
      `${build.accounting.includedFixtures} fixtures, ` +
      `${build.excluded.length} intentionally excluded season(s) ` +
      `(${build.accounting.intentionallyExcludedFixtures} fixtures), ` +
      `wartime absences: ${build.wartimeAbsences.join(', ')}`);
    console.log('accounting:', build.accounting.identity);
    console.log(`difference summary: ${diff.identicalSeasons.length} previously included seasons identical, ` +
      `added: ${diff.addedSeasons.join(', ')}`);
    console.log('output:', output);
    return;
  }

  const output = get('--output', DEFAULT_OUTPUT);
  const csv = loadRawCsv(input);
  const sha256 = PINNED_RAW_INPUT.sha256;
  const { seasons, excluded, rowCount } = buildBaseline(csv);
  const result = {
    generatedFrom: { file: path.relative(ROOT, input), sha256, tier: '1 (Serie A)' },
    seasons, excluded,
  };
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(result));
  console.log(`parsed ${rowCount} tier-1 rows -> ${seasons.length} seasons, ` +
    `${seasons.reduce((s, x) => s + x.matches.length, 0)} matches, ${excluded.length} excluded`);
  console.log('output:', output);
  if (verify) {
    // Three conceptually distinct checks (M6 corrective action, finding M1):
    //   A. Original baseline reconstruction: the 85 included engsoccerdata
    //      seasons (26,012 fixtures) and the original nine-entry exclusion
    //      register, verified against an IMMUTABLE reference derived from the
    //      pre-audit repository state (commit 0db670d), not against constants
    //      used to construct the output. Also cross-checked against the
    //      preserved engsoccerdata seasons in the deployed page.
    //   B. Corrected historical reconstruction: 93 included seasons, 28,516
    //      fixtures, the one-entry corrected register, deterministic rebuild.
    //   C. Integrated website validation: the deployed page carries the
    //      corrected register and the preserved seasons (A cross-check) plus
    //      the separately sourced seasons and the current snapshot.
    const ref = loadReference();
    const verifyReferencePath = get('--verify-reference',
      path.join(ROOT, 'tests', 'fixtures', 'original-baseline-reference.json'));
    const reference = JSON.parse(fs.readFileSync(verifyReferencePath, 'utf8'));
    const sha = (o) => require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex');
    const failures = [];
    const report = (label, ok, detail) => {
      console.log(`verify ${label}: ${ok ? 'OK' : 'FAIL'}${detail ? ' — ' + detail : ''}`);
      if (!ok) failures.push(label);
    };

    // A. Original baseline vs the immutable pre-audit reference
    const aSeasons = sha(seasons) === reference.seasonsSha256;
    const aCount = seasons.length === reference.counts.engsoccerdataSeasons &&
      seasons.reduce((t, s) => t + s.matches.length, 0) === reference.counts.fixtures;
    // The register must equal the pinned current expectation (identical to the
    // pre-audit register except the documented M5 1945-46 wording correction);
    // the pre-audit register is kept verbatim in the reference as audit trail.
    const aRegister = JSON.stringify(excluded) ===
      JSON.stringify(reference.currentExpectedRegister) &&
      JSON.stringify(excluded.map((e) => e.year)) ===
      JSON.stringify(reference.originalExcludedRegister.map((e) => e.year));
    report('A original-baseline seasons (sha256 vs pre-audit commit ' +
      reference.sourceCommit + ')', aSeasons && aCount);
    report('A original-baseline exclusion register (9 pinned years; current wording incl. the approved 1945-46 correction)',
      aRegister && excluded.length === 9);
    // A cross-check: preserved engsoccerdata seasons in the deployed page
    const preservedOk = JSON.stringify(seasons) === JSON.stringify(ref.seasons);
    report('A preserved-seasons equivalence with the deployed page', preservedOk);

    // B. Corrected reconstruction (real errors are surfaced, not swallowed)
    try {
      const manifest = loadManifest(get('--manifest',
        path.join(ROOT, 'data', 'history-corrections.json')));
      const corrected = buildCorrected(csv, manifest);
      const bCount = corrected.seasons.length === 93 &&
        corrected.seasons.reduce((t, s) => t + s.matches.length, 0) === 28516;
      const bRegister = JSON.stringify(corrected.excluded) === JSON.stringify(ref.excluded) &&
        corrected.excluded.map((e) => e.year).join(',') === '1945';
      report('B corrected reconstruction (93 seasons / 28,516 fixtures)', bCount);
      report('B corrected exclusion register (single 1945-46 entry)', bRegister);
    } catch (err) {
      report('B corrected reconstruction', false,
        'buildCorrected failed: ' + err.message.split('\n')[0]);
    }

    // C. Integrated website state summary
    const pageEntries = ref.all.seasons.length;
    const pageFixtures = ref.all.seasons.reduce((t, s) => t + s.matches.length, 0);
    report('C integrated page (engsoccerdata seasons preserved, corrected register deployed, ' +
      `${pageEntries} entries / ${pageFixtures} fixtures total)`,
      preservedOk && JSON.stringify(ref.excluded) !== JSON.stringify(excluded));

    if (failures.length) {
      console.error('verify FAILED: ' + failures.join(', '));
      process.exit(1);
    }
  }
}
