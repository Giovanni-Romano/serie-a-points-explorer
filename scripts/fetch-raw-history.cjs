#!/usr/bin/env node
// Acquire the pinned engsoccerdata raw input for the historical archive.
//
// Retrieves the EXACT pinned version (git blob 37e5b702b25ef5aa9684cd97f181ada8
// 41f67dd) of jalapic/engsoccerdata data-raw/italy.csv via the GitHub git-blob
// API, verifies BOTH the git blob hash and the SHA-256 checksum, and only then
// stores it in the documented git-ignored location (data/raw/). The original
// raw data is never modified; nothing is redistributed.
//
// The repository is not required to be reachable afterwards: builds and tests
// read the verified local copy only.
//
// Usage:
//   node scripts/fetch-raw-history.cjs              # fetch from GitHub API
//   node scripts/fetch-raw-history.cjs --from FILE  # verify+install a local copy
//
// Exit codes: 0 = verified and installed; 1 = any mismatch or retrieval error
// (unexpected input versions are rejected, never installed).

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { PINNED_RAW_INPUT, verifyRawInput, gitBlobSha1 } = require('./build-history.cjs');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'data', 'raw', `italy-${PINNED_RAW_INPUT.gitBlob}.csv`);
const API_URL = `https://api.github.com/repos/${PINNED_RAW_INPUT.repository}/git/blobs/${PINNED_RAW_INPUT.gitBlob}`;

function fail(msg) {
  console.error('ERROR:', msg);
  process.exit(1);
}

function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'serie-a-points-explorer (raw-input acquisition)',
        Accept: 'application/vnd.github+json',
      },
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function install(csvText) {
  const checks = verifyRawInput(csvText); // throws on any mismatch
  fs.mkdirSync(path.dirname(DEST), { recursive: true });
  if (fs.existsSync(DEST)) {
    const existing = fs.readFileSync(DEST, 'utf8');
    if (existing === csvText) {
      console.log(`already present and verified: ${path.relative(ROOT, DEST)}`);
      console.log(`verified: git blob ${checks.gitBlob}`);
      console.log(`verified: sha256    ${checks.sha256}`);
      return;
    }
    // Content that passes BOTH pinned checksums is byte-identical to the
    // original, so replacing a corrupted local copy is safe.
    console.log('replacing existing local copy (it differed from the verified content)');
  }
  fs.writeFileSync(DEST, csvText);
  console.log(`verified: git blob ${checks.gitBlob}`);
  console.log(`verified: sha256    ${checks.sha256}`);
  console.log(`stored:   ${path.relative(ROOT, DEST)} (${csvText.length} bytes, untracked)`);
  console.log('the original raw data was not modified; nothing was redistributed');
}

async function main() {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf('--from');
  if (fromIdx >= 0) {
    const src = args[fromIdx + 1];
    if (!src) fail('--from requires a file path');
    let text;
    try { text = fs.readFileSync(src, 'utf8'); } catch (e) { fail(`cannot read ${src}: ${e.message}`); }
    install(text);
    return;
  }
  console.log(`fetching pinned blob ${PINNED_RAW_INPUT.gitBlob} from GitHub API...`);
  let blob;
  try {
    blob = await httpsGetJson(API_URL);
  } catch (e) {
    fail(`retrieval failed: ${e.message}\n` +
      '  No fallback to an unpinned version is attempted by design.\n' +
      '  Alternatives: retry later, or place any copy of the file manually and run\n' +
      `  node scripts/fetch-raw-history.cjs --from <file> (both checksums are enforced).`);
  }
  if (blob.encoding !== 'base64' || typeof blob.content !== 'string') {
    fail(`unexpected API response encoding: ${JSON.stringify(blob).slice(0, 200)}`);
  }
  if (blob.sha !== PINNED_RAW_INPUT.gitBlob) {
    fail(`API returned blob ${blob.sha}, expected ${PINNED_RAW_INPUT.gitBlob}`);
  }
  const text = Buffer.from(blob.content.replace(/\n/g, ''), 'base64').toString('utf8');
  if (gitBlobSha1(text) !== PINNED_RAW_INPUT.gitBlob) {
    fail('decoded content does not hash to the pinned git blob; rejecting');
  }
  install(text);
}

main();
