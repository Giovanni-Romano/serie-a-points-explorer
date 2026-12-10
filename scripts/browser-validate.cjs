#!/usr/bin/env node
// Headless-Chrome validation matrix for the six content pages (M7 finding F:
// full original matrix 6 pages x {EN,IT} x {light,dark} x {desktop,mobile} =
// 48 configurations, with page-specific assertions).
//
// Live-feed handling (M7 finding C): every run launches Chrome with
// --host-resolver-rules=MAP * ~NOTFOUND, which makes any network request fail
// DNS resolution deterministically and immediately (file:// resources are
// unaffected). The pages' live current-season refresh therefore cannot alter
// the dataset: each run asserts the computed DATA state EQUALS the embedded
// snapshot at every sample, and records the feed status text as evidence that
// the refresh path ran and was denied. This is fixed-input validation; a
// separate live-refresh validation is not part of this driver (the production
// site's normal live-update behaviour is untouched).
//
// Page-specific assertions (M7 finding A): every expected element is REQUIRED.
// A missing expected element is recorded as a failure, never a silent bypass.
// The Historical Boundaries suite targets the real controls (#season, #team,
// #objective, #k, #window) and rendered outputs (#chart, #status,
// #boundaries-empty, #summary-rows, #export), verified against the actual
// implementation in src/boundaries.js, and records explicit execution evidence
// in the results artifact.
//
// Usage: node scripts/browser-validate.cjs [--out build/m7-fixes]
//        [--pages overview,analysis,boundaries,early-season,data,methodology]
//        [--languages en,it] [--themes light,dark] [--viewports desktop,mobile]
//        [--open] [--no-screenshots]
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const argVal = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const has = (name) => args.includes(name);
const outDir = path.join(root, argVal('--out', 'build/m7-fixes'));
const browserDir = path.join(outDir, 'browser');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGES = argVal('--pages',
  'overview,analysis,boundaries,early-season,data,methodology').split(',');
const LANGS = argVal('--languages', 'en,it').split(',');
const THEMES = argVal('--themes', 'light,dark').split(',');
const VIEWPORTS = argVal('--viewports', 'desktop,mobile').split(',');
const OPEN = has('--open');
const SCREENSHOTS = !has('--no-screenshots');
fs.mkdirSync(browserDir, { recursive: true });

const FULL_ARCHIVE_PAGES = ['overview', 'analysis', 'data', 'boundaries'];
const EMBEDDED_RE = /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/;

// __PART2__

// The page-side check script. Runs inside each page's realm via w.eval and
// returns a JSON-serializable result. Required-but-missing elements are
// recorded in missingElements (never silently skipped).
const CHECK_JS = `
  function pageChecks(page) {
    var out = { page: page, missingElements: [], checks: {}, failures: [] };
    var $ = function (id) { return document.getElementById(id); };
    function req(ids) {
      [].concat(ids).forEach(function (id) {
        if (!$ (id)) out.missingElements.push(id);
      });
    }
    function ck(name, ok, detail) {
      out.checks[name] = { pass: !!ok, detail: detail === undefined ? null : detail };
      if (!ok) out.failures.push(name + (detail !== undefined ? ': ' + JSON.stringify(detail) : ''));
    }
    function completedCount(seasons) {
      return seasons.filter(function (s) {
        return s.matches.length >= s.teams.length * (s.teams.length - 1);
      }).length;
    }
    // ---- common: language, theme, feed evidence ----
    out.lang = document.documentElement.lang;
    out.theme = document.documentElement.dataset.theme || 'none';
    out.title = document.title;
    out.textOverflow = (function () {
      var n = 0, ex = [];
      [].slice.call(document.querySelectorAll('body *')).forEach(function (el) {
        if (!el.textContent.trim() || el.children.length || el.offsetWidth < 8) return;
        if (el.scrollWidth > el.offsetWidth + 2) { n++; if (ex.length < 8) ex.push(el.textContent.trim().slice(0, 60)); } });
      return { count: n, examples: ex };
    })();
    out.translations = (function () {
      var tr = 0;
      document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var key = el.getAttribute('data-i18n');
        if (key && el.textContent.trim() && el.textContent.trim() !== key) tr++;
      });
      return tr;
    })();
    var status = $('importstatus');
    out.feed = { statusElementPresent: !!status, statusText: status ? status.textContent : null };
    // ---- dataset scope by page ----
    var tag = $('embedded-data');
    if (FULLPAGES.indexOf(page) >= 0) {
      req('embedded-data');
      ck('embeddedDataPresent', !!tag);
      if (tag) {
        var ed = JSON.parse(tag.textContent);
        out.embedded = { seasons: ed.seasons.length,
          fixtures: ed.seasons.reduce(function (t, s) { return t + s.matches.length; }, 0),
          completed: completedCount(ed.seasons),
          currentSeasonMatches: (ed.seasons.find(function (s) { return s.y === 2026; }) || {}).matches.length,
          retrieved: ed.retrieved };
        ck('embedded95Seasons', out.embedded.seasons === 95, out.embedded.seasons);
        ck('embedded29024Fixtures', out.embedded.fixtures === 29024, out.embedded.fixtures);
        ck('embedded94Completed', out.embedded.completed === 94, out.embedded.completed);
        ck('embeddedCurrent128', out.embedded.currentSeasonMatches === 128, out.embedded.currentSeasonMatches);
        ck('embeddedRetrieved', out.embedded.retrieved === '2026-12-01', out.embedded.retrieved);
      }
      if (typeof DATA !== 'undefined') {
        out.data = { seasons: DATA.seasons.length,
          fixtures: DATA.seasons.reduce(function (t, s) { return t + s.matches.length; }, 0),
          completed: completedCount(DATA.seasons),
          currentSeasonMatches: (DATA.seasons.find(function (s) { return s.y === 2026; }) || {}).matches.length };
        ck('dataEqualsEmbedded',
          out.embedded && out.data &&
          out.data.seasons === out.embedded.seasons &&
          out.data.fixtures === out.embedded.fixtures &&
          out.data.completed === out.embedded.completed &&
          out.data.currentSeasonMatches === out.embedded.currentSeasonMatches,
          { data: out.data, embedded: out.embedded });
      } else ck('dataEqualsEmbedded', false, 'DATA undefined');
    }
    // ---- untranslated data-i18n elements (sampling done by the harness) ----
    out.untranslated = (function () {
      var empties = [].slice.call(document.querySelectorAll('[data-i18n]')).filter(function (el) {
        return !el.hidden && el.offsetParent !== null && !el.textContent.trim(); });
      return { count: empties.length,
        elements: empties.map(function (el) { return { tag: el.tagName, id: el.id,
          i18n: el.getAttribute('data-i18n'), outer: el.outerHTML.slice(0, 120) }; }) };
    })();
    // ---- page-specific assertions ----
    function optValues(sel) {
      return [].slice.call(sel.options).map(function (o) { return o.value; });
    }
    var RECOVERED = [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001];
    if (page === 'overview' || page === 'analysis') {
      req(['season', 'm', 'era', 'size', 'sch', 'importstatus', 'refresh']);
      var sel = $('season');
      if (sel) {
        var vals = optValues(sel);
        ck('seasonSelectorAllSeasons', vals.length === 95, vals.length);
        ck('seasonSelectorRecoveredPresent',
          RECOVERED.every(function (y) { return vals.indexOf(String(y)) >= 0; }),
          RECOVERED.filter(function (y) { return vals.indexOf(String(y)) < 0; }));
      }
      var size = $('size');
      if (size) {
        var sv = optValues(size);
        ck('leagueSize21Option', sv.indexOf('21') >= 0, sv);
        ck('leagueSizeOptions', ['0', '20', '18', '16', '21'].every(function (v) { return sv.indexOf(v) >= 0; }), sv);
      }
      if (page === 'analysis') req(['schedule-mode-0', 'schedule-mode-1', 'schedule-mode-2']);
    }
    if (page === 'data') {
      req(['archive-seasons', 'archive-matches', 'archive-latest', 'archive-coverage',
        'historical-recovery', 'excluded-list', 'snapshot-coverage', 'importstatus']);
      var counters = { seasons: ($('archive-seasons') || {}).textContent,
        matches: ($('archive-matches') || {}).textContent,
        coverage: ($('archive-coverage') || {}).textContent };
      out.dataCounters = counters;
      ck('dataCounterSeasons', /95/.test(String(counters.seasons)), counters.seasons);
      ck('dataCounterMatches', /29[.,]024/.test(String(counters.matches)), counters.matches);
      ck('recoverySectionPresent', !!$('historical-recovery'));
      ck('excludedListPresent', document.querySelectorAll('#excluded-list *').length > 0);
      var prose = document.body.textContent;
      ck('register1945Wording', /officially played as an exceptional multi-stage|ufficialmente disputato come competizione eccezionale/.test(prose));
      ck('wartimeSeasonsWording',
        /standard Serie A championship was not played|campionato di Serie A standard non fu disputato/.test(prose));
    }
    if (page === 'early-season') {
      req(['embedded-data', 'early-summary', 'early-results', 'early-points-chart',
        'early-rank-chart', 'early-rows', 'importstatus']);
      if (tag) {
        var edES = JSON.parse(tag.textContent);
        out.embedded = { seasons: edES.seasons.length,
          fixtures: edES.seasons.reduce(function (t, s) { return t + s.matches.length; }, 0),
          retrieved: edES.retrieved };
        ck('earlySeasonEmbeddedSnapshotOnly', out.embedded.seasons === 1 &&
          out.embedded.fixtures === 128, out.embedded);
        ck('earlySeasonRetrieved', out.embedded.retrieved === '2026-12-01', out.embedded.retrieved);
      }
      var rows = $('early-rows');
      ck('earlyRowsPopulated', !!rows && rows.children.length > 0,
        rows ? rows.children.length : 0);
      ck('earlyPointsChartDrawn', !!$('early-points-chart') &&
        $('early-points-chart').querySelectorAll('path,circle,polyline,line,rect').length > 0,
        $('early-points-chart') ? $('early-points-chart').childNodes.length : 0);
      ck('earlyRankChartDrawn', !!$('early-rank-chart') &&
        $('early-rank-chart').querySelectorAll('path,circle,polyline,line,rect').length > 0,
        $('early-rank-chart') ? $('early-rank-chart').childNodes.length : 0);
      var sum = $('early-summary');
      ck('earlySummaryPresent', !!sum && String(sum.textContent).trim().length > 0,
        sum ? sum.textContent.trim().slice(0, 80) : null);
    }
    if (page === 'methodology') {
      // No dataset embedding by design; validate content anchors and prose.
      ck('noEmbeddedDatasetByDesign', !tag,
        'methodology.html intentionally embeds no match dataset');
      var anchors = { boundaries: !!document.getElementById('boundaries'),
        archive: !!document.getElementById('archive') };
      out.anchors = anchors;
      ck('methodologyBoundariesAnchor', anchors.boundaries);
      ck('methodologyArchiveSection', anchors.archive ||
        /Historical archive|Archivio storico/.test(document.body.textContent));
      ck('methodologyProse', document.querySelectorAll('section').length > 3,
        document.querySelectorAll('section').length);
    }
    if (page === 'boundaries') {
      // ---- Historical Boundaries suite (M7 finding A) ----
      // Real control ids verified against src/boundaries.js: season, team,
      // objective, k, window; rendered outputs: chart, status,
      // boundaries-empty, summary-rows, export.
      var ids = ['season', 'team', 'objective', 'k', 'window', 'chart', 'status',
        'boundaries-empty', 'boundaries-error', 'summary-rows', 'export', 'importstatus'];
      req(ids);
      if (out.missingElements.length === 0) {
        var B = { executed: true, focusOptions: {}, windowOptions: {},
          objectiveOptions: {}, customK: {}, renders: {}, assertions: {} };
        var season = $('season'), team = $('team'), objective = $('objective'),
          kSel = $('k'), winSel = $('window'), chart = $('chart');
        var fo = optValues(season);
        B.focusOptions = { count: fo.length, values: fo };
        B.assertions.focusCount23 = fo.length === 23;
        B.assertions.focusAllEligible = fo.every(function (v) { return +v >= 2004; });
        B.assertions.recoveredAbsent = RECOVERED.every(function (y) { return fo.indexOf(String(y)) < 0; });
        B.assertions.year2001Absent = fo.indexOf('2001') < 0;
        var wo = optValues(winSel);
        B.windowOptions = { count: wo.length, values: wo };
        B.assertions.fiveHistoricalPeriods = wo.length === 5 &&
          ['0', '5', '10', '15', '20'].every(function (v) { return wo.indexOf(v) >= 0; });
        var oo = optValues(objective);
        B.objectiveOptions = { count: oo.length, values: oo };
        B.assertions.objectiveOptions = oo.indexOf('') === 0 &&
          ['championship', 'top-4', 'top-5', 'top-6', 'avoid-relegation', 'custom']
            .every(function (v) { return oo.indexOf(v) >= 0; });
        // custom top-k 1..19 for a 20-club focus season
        season.value = '2014'; season.dispatchEvent(new Event('change'));
        objective.value = 'custom'; objective.dispatchEvent(new Event('change'));
        var ko = optValues(kSel).filter(function (v) { return v !== ''; });
        B.customK = { count: ko.length, values: ko };
        B.assertions.customK1to19 = ko.length === 19 &&
          ko.every(function (v, i) { return v === String(i + 1); });
        // rendered-output checks on eligible focus seasons
        function render(fy, obj, kval, win) {
          season.value = String(fy); season.dispatchEvent(new Event('change'));
          winSel.value = String(win); winSel.dispatchEvent(new Event('change'));
          objective.value = obj; objective.dispatchEvent(new Event('change'));
          if (obj === 'custom') {
            kSel.value = String(kval); kSel.dispatchEvent(new Event('change'));
          }
          var teams = optValues(team).filter(function (v) { return v; });
          if (!teams.length) return { error: 'no team options' };
          team.value = teams[0]; team.dispatchEvent(new Event('change'));
          var empty = $('boundaries-empty');
          return {
            emptyVisible: !empty.hidden && String(empty.textContent).trim().length > 0,
            emptyText: String(empty.textContent).trim().slice(0, 60),
            statusText: String($('status').textContent).trim().slice(0, 60),
            chartMarks: chart.querySelectorAll('path,circle,polyline,line,rect').length,
            summaryRows: $('summary-rows').children.length,
            exportEnabled: !$('export').disabled
          };
        }
        // Rendered-output checks. Focus 2004-05 is the EARLIEST eligible focus
        // season: with window=all its historical reference sample is empty by
        // design, so it must show the graceful empty-sample state. All other
        // probed focus seasons (2014, 2026) must render the full chart, the
        // latest-match summary and an enabled export.
        ['championship', 'top-4', 'top-5', 'top-6', 'avoid-relegation']
          .forEach(function (obj) {
            [2026, 2014].forEach(function (fy) {
              B.renders[obj + '|' + fy + '|w0'] = render(fy, obj, null, 0);
            });
            B.renders[obj + '|2004|w0-emptySample'] = render(2004, obj, null, 0);
          });
        [1, 10, 19].forEach(function (kval) {
          B.renders['custom-k' + kval + '|2014|w0'] = render(2014, 'custom', kval, 0);
        });
        B.renders['championship|2014|w5'] = render(2014, 'championship', null, 5);
        B.renders['championship|2014|w20'] = render(2014, 'championship', null, 20);
        var badRenders = Object.keys(B.renders).filter(function (key) {
          var r = B.renders[key];
          if (r.error) return true;
          if (/2004\|w0-emptySample/.test(key))
            return !(r.emptyVisible && r.emptyText.length > 0);
          return r.emptyVisible || r.chartMarks < 1 || r.summaryRows < 1 || !r.exportEnabled;
        });
        B.assertions.rendersComplete = badRenders.length === 0;
        B.assertions.emptySampleGraceful = Object.keys(B.renders)
          .filter(function (key) { return /2004\|w0-emptySample/.test(key); })
          .every(function (key) {
            var r = B.renders[key];
            return r.emptyVisible && r.emptyText.length > 0;
          });
        B.badRenders = badRenders;
        out.boundaries = B;
        Object.keys(B.assertions).forEach(function (name) {
          ck('boundaries.' + name, B.assertions[name]);
        });
        ck('boundaries.rendersComplete', B.assertions.rendersComplete, badRenders);
      } else {
        out.boundaries = { executed: false, missingElements: out.missingElements.slice() };
        ck('boundaries.requiredElementsPresent', false, out.missingElements);
      }
    }
    return out;
  }
  return pageChecks(PAGE_NAME);`;

function makeHarness(page, lang, theme, viewport) {
  // FULLPAGES and PAGE_NAME are substituted into the check script so it can
  // branch per page without any global leakage.
  const injected = CHECK_JS
    .replace('FULLPAGES', JSON.stringify(FULL_ARCHIVE_PAGES))
    .replace('PAGE_NAME', JSON.stringify(page));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<script>try{localStorage.setItem('serie-a-observatory.language','${lang}');localStorage.setItem('serie-a-observatory.theme','${theme}');}catch(e){}
var f=document.createElement('iframe');
f.src='../../../${page}.html';f.style.width='100%';f.style.height='900px';
document.body.appendChild(f);
var tries=0;
var poll=setInterval(function(){
  tries++;
  var w=null,d=null;
  try{w=f.contentWindow;d=f.contentDocument;}catch(e){}
  if(!d||d.readyState!=='complete'||!w||!w.document.body||tries>300)return;
  if(w.__HARNESS_RUNNING__)return;
  w.__HARNESS_RUNNING__=true;
  // sampling: 8 samples; keep the max untranslated count with identities and
  // the last full check result
  var maxU=0, maxAt=null, samples=[];
  var sample=setInterval(function(){
    var r={};
    try{ r=w.eval('(function(){'+${JSON.stringify(injected)}+'})()'); }catch(e){ r={fatal:String(e)}; }
    samples.push(r);
    var u=(r&&r.untranslated&&r.untranslated.count)||0;
    if(u>maxU){maxU=u;maxAt={sample:samples.length-1,elements:r.untranslated.elements};}
    if(samples.length>=8){clearInterval(sample);clearInterval(poll);
      var last=samples[samples.length-1];
      last.untranslatedSampling={samples:samples.length,maxCount:maxU,evidence:maxAt};
      last.dataStableAcrossSamples=samples.every(function(s){
        return JSON.stringify(s.data||null)===JSON.stringify(last.data||null);});
      var pre=document.getElementById('results');
      pre.textContent=JSON.stringify(last);
      window.__DONE__=true;}
  },200);
},100);
</script>
<pre id="results" style="display:none"></pre></body></html>`;
}

const results = [];
for (const page of PAGES) for (const lang of LANGS) for (const theme of THEMES) for (const viewport of VIEWPORTS) {
  const label = `${page}-${lang}-${theme}-${viewport}`;
  process.stdout.write(label + ' ');
  const harnessPath = path.join(browserDir, `harness-${label}.html`);
  fs.writeFileSync(harnessPath, makeHarness(page, lang, theme, viewport));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-hist-'));
  const png = path.join(browserDir, `shot-${label}.png`);
  const cmd = ['--headless=new', '--disable-gpu', '--no-first-run',
    `--user-data-dir=${profile}`, '--allow-file-access-from-files',
    // M7 finding C: block DNS resolution so the pages' live current-season
    // refresh cannot reach the network (deterministic fixed-input validation).
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--window-size=' + (viewport === 'desktop' ? '1280,900' : '390,844'),
    '--virtual-time-budget=16000'];
  if (SCREENSHOTS) cmd.push(`--screenshot=${png}`);
  cmd.push('--dump-dom', 'file://' + harnessPath);
  try {
    const dom = execFileSync(chrome, cmd,
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    const m = dom.match(/<pre id="results"[^>]*>([\s\S]*?)<\/pre>/);
    let checks = m ? JSON.parse(m[1]) : { fatal: 'NO RESULTS (dump len ' + dom.length + ')' };
    checks.config = { page, language: lang, theme, viewport,
      liveFetching: 'blocked (--host-resolver-rules=MAP * ~NOTFOUND)' };
    const pageHtml = fs.readFileSync(path.join(root, `${page}.html`), 'utf8');
    const em = pageHtml.match(EMBEDDED_RE);
    checks.embeddedProvenance = {
      snapshotSha256: em ? crypto.createHash('sha256').update(em[1]).digest('hex').slice(0, 16) : null };
    fs.writeFileSync(path.join(browserDir, `checks-${label}.json`), JSON.stringify(checks, null, 1));
    results.push(checks);
    console.log('ok failures=' + (checks.failures || []).length +
      ' untranslatedMax=' + ((checks.untranslatedSampling || {}).maxCount));
  } catch (e) {
    results.push({ config: { page, language: lang, theme, viewport }, fatal: String(e).slice(0, 300) });
    console.log('FAILED ' + String(e).slice(0, 120));
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
    if (!OPEN) fs.rmSync(harnessPath, { force: true });
  }
}

// ---- aggregate + assertions ----
const brief = results.map((r) => ({
  config: r.config, fatal: r.fatal || null,
  missingElements: r.missingElements,
  embedded: r.embedded, data: r.data, embeddedProvenance: r.embeddedProvenance,
  dataEqualsEmbedded: r.checks && r.checks.dataEqualsEmbedded,
  dataStableAcrossSamples: r.dataStableAcrossSamples,
  feed: r.feed,
  untranslatedMax: (r.untranslatedSampling || {}).maxCount,
  untranslatedEvidence: (r.untranslatedSampling || {}).evidence,
  textOverflowCount: r.textOverflow && r.textOverflow.count,
  lang: r.lang, theme: r.theme, translations: r.translations,
  dataCounters: r.dataCounters, anchors: r.anchors,
  boundaries: r.boundaries && {
    executed: r.boundaries.executed,
    missingElements: r.boundaries.missingElements,
    focusOptions: r.boundaries.focusOptions,
    windowOptions: r.boundaries.windowOptions,
    objectiveOptions: r.boundaries.objectiveOptions,
    customK: r.boundaries.customK && { count: r.boundaries.customK.count,
      first: (r.boundaries.customK.values || [])[0],
      last: (r.boundaries.customK.values || []).slice(-1)[0] },
    assertions: r.boundaries.assertions,
    renderCount: Object.keys(r.boundaries.renders || {}).length,
    badRenders: r.boundaries.badRenders,
    sampleRenders: Object.fromEntries(Object.entries(r.boundaries.renders || {})
      .filter(([k]) => /championship\|2026|championship\|2014\|w5|custom-k19/.test(k))
      .map(([k, v]) => [k, { emptyVisible: v.emptyVisible, chartMarks: v.chartMarks,
        summaryRows: v.summaryRows, exportEnabled: v.exportEnabled }])),
  },
  checksFailed: (r.failures || []),
}));
const failures = [];
for (const r of results) {
  const c = r.config;
  if (r.fatal) { failures.push(`${c.page}/${c.language}/${c.theme}/${c.viewport}: fatal ${r.fatal}`); continue; }
  for (const f of r.failures || []) failures.push(`${c.page}/${c.language}/${c.viewport}: ${f}`);
  if ((r.missingElements || []).length)
    failures.push(`${c.page}: missing required elements: ${r.missingElements}`);
  if ((r.untranslatedSampling || {}).maxCount !== 0)
    failures.push(`${c.page}/${c.language}: untranslated max ${r.untranslatedSampling.maxCount} ` +
      JSON.stringify((r.untranslatedSampling || {}).evidence));
  if (r.lang !== c.language) failures.push(`${c.page}: lang ${r.lang} != ${c.language}`);
  if (r.theme !== c.theme) failures.push(`${c.page}: theme ${r.theme} != ${c.theme}`);
  if (r.textOverflow && r.textOverflow.count > 0)
    failures.push(`${c.page}/${c.viewport}: text overflow ${r.textOverflow.count}: ` +
      (r.textOverflow.examples || []).join(' | '));
  if (r.dataStableAcrossSamples === false)
    failures.push(`${c.page}: DATA state changed across samples (live feed not effectively blocked)`);
}
const boundariesRuns = results.filter((r) => r.config.page === 'boundaries' && !r.fatal);
const boundariesCoverage = {
  runs: boundariesRuns.length,
  assertionExecuted: boundariesRuns.length > 0 &&
    boundariesRuns.every((r) => r.boundaries && r.boundaries.executed === true),
  requiredElementsAsserted: boundariesRuns.length > 0 &&
    boundariesRuns.every((r) => (r.missingElements || []).length === 0),
  perRunAssertionNames: boundariesRuns.length
    ? Object.keys(boundariesRuns[0].boundaries.assertions) : [],
  renderChecksPerRun: boundariesRuns.length
    ? Object.keys(boundariesRuns[0].boundaries.renders).length : 0,
};
const aggregate = {
  driver: 'scripts/browser-validate.cjs',
  matrix: `${PAGES.length} pages x ${LANGS.length} languages x ${THEMES.length} themes x ${VIEWPORTS.length} viewports = ${PAGES.length * LANGS.length * THEMES.length * VIEWPORTS.length} runs`,
  liveFeedHandling: {
    mechanism: 'Chrome launched with --host-resolver-rules=MAP * ~NOTFOUND: every network request fails DNS resolution deterministically; file:// resources unaffected',
    verification: 'each run samples the computed DATA state 8 times and asserts it is identical to the embedded snapshot throughout (dataEqualsEmbedded + dataStableAcrossSamples), and records the feed status text showing the refresh path ran and fell back to the saved snapshot',
    scope: 'fixed-input validation only; live-refresh behaviour of the production site is deliberately not exercised here',
  },
  pageScopes: {
    fullArchive: FULL_ARCHIVE_PAGES,
    earlySeason: 'current-season snapshot (1 season / 128 fixtures) + derived artifacts',
    methodology: 'no match dataset by design; content anchors asserted instead',
  },
  boundariesAssertionCoverage: boundariesCoverage,
  runs: results.length, failures,
  results: brief,
};
fs.writeFileSync(path.join(outDir, 'browser-validate.json'), JSON.stringify(aggregate, null, 1));
console.log('\n' + JSON.stringify({ runs: results.length,
  boundaries: boundariesCoverage, failures }, null, 1));
process.exit(failures.length ? 1 : 0);