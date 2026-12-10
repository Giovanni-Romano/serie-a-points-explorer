#!/usr/bin/env node
// Shared helpers for data/history-corrections.json (Milestone 1; see
// PLAN-historical-data-audit.md). Used by the CLI validator
// (scripts/check-corrections.cjs) and the tests; Milestone 2 will reuse
// applyCorrections() to build the recovered seasons.
//
// The manifest is the single source of truth for every correction. All counts
// are derived programmatically — never hand-maintained.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'data', 'history-corrections.json');

const CORRECTION_TYPES = ['redate', 'reseason', 'swap-home-away', 'correct-score', 'add-fixture'];
const FIELDS = ['season', 'date', 'home', 'away', 'hg', 'vg'];

function validateManifestObject(m) {
  if (m.schema !== 'history-corrections/1') {
    throw new Error(`Unexpected manifest schema: ${m.schema}`);
  }
  const ids = new Set();
  for (const c of m.corrections) {
    if (!c.id || ids.has(c.id)) throw new Error(`Missing or duplicate correction id: ${c.id}`);
    ids.add(c.id);
    if (!CORRECTION_TYPES.includes(c.type)) {
      throw new Error(`${c.id}: unknown type ${c.type}`);
    }
    if (!Array.isArray(c.sources) || !c.sources.length) {
      throw new Error(`${c.id}: no sources recorded`);
    }
    for (const s of c.sources) {
      if (!m.sourceRegistry[s]) throw new Error(`${c.id}: unknown source key ${s}`);
    }
    if (c.type === 'add-fixture') {
      if (c.original) throw new Error(`${c.id}: add-fixture must not carry an original record`);
      for (const f of FIELDS) {
        if (c.corrected[f] === undefined) throw new Error(`${c.id}: corrected.${f} missing`);
      }
    } else {
      for (const f of FIELDS) {
        if (c.original[f] === undefined) throw new Error(`${c.id}: original.${f} missing`);
      }
      for (const f of ['date', 'home', 'away', 'hg', 'vg']) {
        if (c.corrected[f] === undefined) throw new Error(`${c.id}: corrected.${f} missing`);
      }
      if (c.type === 'correct-score') {
        // A score correction changes exactly one goal field on the identified
        // record: date, home, away and hg must be unchanged, and vg must differ.
        for (const f of ['date', 'home', 'away', 'hg']) {
          if (c.corrected[f] !== c.original[f]) {
            throw new Error(`${c.id}: correct-score must not change ${f}`);
          }
        }
        if (c.corrected.vg === c.original.vg) {
          throw new Error(`${c.id}: correct-score must change vg`);
        }
      }
    }
  }
  for (const [key, s] of Object.entries(m.sourceRegistry)) {
    if (!s.url || !s.retrieved || !s.attribution) {
      throw new Error(`source ${key}: url, retrieved and attribution are required`);
    }
  }
  return m;
}

function loadManifest(manifestPath = MANIFEST_PATH) {
  return validateManifestObject(JSON.parse(fs.readFileSync(manifestPath, 'utf8')));
}

// Locate an original raw record unambiguously: (season, date, home, away) must
// match exactly one tier-1 row, and its scores must agree with the manifest.
function locateOriginal(rows, c) {
  const o = c.original;
  const matches = rows.filter((r) => r.season === o.season && r.date === o.date &&
    r.home === o.home && r.away === o.away);
  if (matches.length !== 1) return matches;
  const r = matches[0];
  if (r.hg !== o.hg || r.vg !== o.vg) {
    throw new Error(`${c.id}: original record found but scores disagree ` +
      `(manifest ${o.hg}-${o.vg}, csv ${r.hg}-${r.vg})`);
  }
  return matches;
}

// Field-level diff between an original and a corrected record (both expressed
// over the six fields). Home/away swaps therefore modify home, away and — when
// the scores differ — hg and vg as well.
function fieldDiff(c) {
  const a = c.original;
  const b = c.corrected;
  return FIELDS.filter((f) => a[f] !== b[f]);
}

// Apply the manifest to the raw rows and rebuild every season exactly like
// buildBaseline() does (unique raw names sorted, display map, matches sorted by
// date then home index). Seasons touched by the manifest are recovered into the
// main archive; 1945-46 stays excluded. Returns { seasons, excluded, recovered }.
function applyCorrections(rows, manifest, displayName) {
  const byOriginal = new Map(); // key -> correction
  for (const c of manifest.corrections) {
    if (c.type === 'add-fixture') continue;
    const k = `${c.original.season}|${c.original.date}|${c.original.home}|${c.original.away}`;
    if (byOriginal.has(k)) throw new Error(`two corrections target the same original record: ${k}`);
    byOriginal.set(k, c);
  }
  const corrected = new Map(); // season -> rows
  const ensure = (s) => { if (!corrected.has(s)) corrected.set(s, []); return corrected.get(s); };
  const originalKeys = new Set(rows.map((r) =>
    `${r.season}|${r.date}|${r.home}|${r.away}`));
  const matched = new Set();
  for (const r of rows) {
    const k = `${r.season}|${r.date}|${r.home}|${r.away}`;
    const c = byOriginal.get(k);
    if (c) {
      matched.add(k);
      if (c.original.hg !== r.hg || c.original.vg !== r.vg) {
        throw new Error(`${c.id}: score mismatch against raw CSV`);
      }
      const t = { season: c.corrected.season ?? r.season, date: c.corrected.date,
        home: c.corrected.home, away: c.corrected.away,
        hg: c.corrected.hg, vg: c.corrected.vg, tier: '1' };
      ensure(t.season).push(t);
    } else {
      ensure(r.season).push({ ...r });
    }
  }
  for (const [k, c] of byOriginal) {
    if (!matched.has(k)) {
      throw new Error(`${c.id}: original record not found in the raw input (${k}) — ` +
        'the input may already be corrected or the manifest may not match the raw data');
    }
  }
  for (const c of manifest.corrections) {
    if (c.type !== 'add-fixture') continue;
    const k = `${c.corrected.season}|${c.corrected.date}|${c.corrected.home}|${c.corrected.away}`;
    if (originalKeys.has(k)) throw new Error(`${c.id}: added fixture already exists in the raw CSV`);
    ensure(c.corrected.season).push({
      season: c.corrected.season, date: c.corrected.date, home: c.corrected.home,
      away: c.corrected.away, hg: c.corrected.hg, vg: c.corrected.vg, tier: '1',
    });
  }
  const recovered = new Set();
  for (const c of manifest.corrections) {
    if (c.original) recovered.add(c.original.season);
    recovered.add(c.corrected.season);
  }
  const seasons = [];
  const excluded = [];
  for (const [y, rs] of [...corrected.entries()].sort((a, b) => a[0] - b[0])) {
    const names = [...new Set(rs.flatMap((r) => [r.home, r.away]))].sort();
    const idx = new Map(names.map((n, i) => [n, i]));
    const teams = names.map(displayName);
    const matches = rs.map((r) => [r.date, idx.get(r.home), idx.get(r.away), r.hg, r.vg])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
    seasons.push({ y, teams, matches,
      source: recovered.has(y) ? 'engsoccerdata-corrected' : 'engsoccerdata' });
  }
  return { seasons, excluded, recovered, correctedRows: corrected };
}

// Derive every reported count from the manifest + raw rows.
function deriveCounts(rows, manifest) {
  const perSeason = {};
  const perType = {};
  let uniqueRecords = 0;
  let fieldModifications = 0;
  let additions = 0;
  const problems = [];
  for (const c of manifest.corrections) {
    const key = c.original ? c.original.season : c.corrected.season;
    perSeason[key] = perSeason[key] || { corrections: 0, fieldModifications: 0, additions: 0, byType: {} };
    perSeason[key].corrections += 1;
    perType[c.type] = (perType[c.type] || 0) + 1;
    perSeason[key].byType[c.type] = (perSeason[key].byType[c.type] || 0) + 1;
    if (c.type === 'add-fixture') {
      additions += 1;
      perSeason[key].additions += 1;
      continue;
    }
    const matches = locateOriginal(rows, c);
    if (matches.length !== 1) {
      problems.push(`${c.id}: original record matched ${matches.length} rows`);
      continue;
    }
    uniqueRecords += 1;
    const diff = fieldDiff(c);
    fieldModifications += diff.length;
    perSeason[key].fieldModifications += diff.length;
  }
  return { uniqueRecords, fieldModifications, additions, perSeason, perType, problems };
}

// Per-season accounting: distinguishes corrections by ORIGINAL season (where
// the raw record lives) and by CORRECTED season (where it ends up), so the ten
// records reassigned from 1947 to 1946 are counted once as "out" of 1947 and
// once as "in" to 1946 — never double-counted within one season.
function deriveAccounting(rows, manifest) {
  const acc = {};
  const ensure = (y) => {
    if (!acc[y]) {
      acc[y] = { originalFixtures: rows.filter((r) => r.season === y).length,
        dateOnly: 0, scoreCorrections: 0, swaps: 0, inFromOtherSeasons: 0,
        outToOtherSeasons: 0, addedFixtures: 0, resultingFixtures: 0, resultingTeams: 0 };
    }
    return acc[y];
  };
  for (const c of manifest.corrections) {
    if (c.type === 'redate') {
      ensure(c.original.season).dateOnly += 1;
    } else if (c.type === 'correct-score') {
      ensure(c.original.season).scoreCorrections += 1;
    } else if (c.type === 'swap-home-away') {
      ensure(c.original.season).swaps += 1;
    } else if (c.type === 'reseason') {
      ensure(c.original.season).outToOtherSeasons += 1;
      ensure(c.corrected.season).inFromOtherSeasons += 1;
    } else {
      ensure(c.corrected.season).addedFixtures += 1;
    }
  }
  const touched = Object.keys(acc).map(Number);
  for (const y of touched) {
    const a = acc[y];
    a.resultingFixtures = a.originalFixtures - a.outToOtherSeasons +
      a.inFromOtherSeasons + a.addedFixtures;
  }
  // Resulting team counts from the applied archive (phantom names vanish).
  return { acc, touched: touched.sort((x, y) => x - y) };
}

module.exports = {
  MANIFEST_PATH, CORRECTION_TYPES, FIELDS,
  loadManifest, validateManifestObject, locateOriginal, fieldDiff,
  applyCorrections, deriveCounts, deriveAccounting,
};
