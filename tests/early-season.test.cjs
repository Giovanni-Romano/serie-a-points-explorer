const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {loadPage} = require('./helpers.cjs');
const root = path.resolve(__dirname, '..');
const math = fs.readFileSync(path.join(root, 'src/early-season-math.js'), 'utf8');
const api = vm.runInNewContext(math + '\n({pearsonCorrelation, averageRanks, standingRanks, spearmanCorrelation, earlySeasonSeries})');
const data = vm.runInNewContext(fs.readFileSync(path.join(root, 'src/early-season-data.js'), 'utf8') + '\nEARLY_SEASON_DATA');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('correlation handles exact association, ties and undefined variation', () => {
  close(api.pearsonCorrelation([1,2,3], [3,2,1]), -1);
  close(api.spearmanCorrelation([1,1,3], [4,4,8]), 1);
  assert.deepEqual(Array.from(api.averageRanks([5,2,2,9])), [3,1.5,1.5,4]);
  assert.deepEqual(Array.from(api.standingRanks([{p:3,gd:2,gf:3,name:'Z'}, {p:3,gd:2,gf:3,name:'A'}, {p:3,gd:1,gf:4}, {p:0,gd:-5,gf:0}])), [1.5,1.5,3,4]);
  assert.equal(api.pearsonCorrelation([1,1], [1,2]), null);
  assert.equal(api.pearsonCorrelation(Array(20).fill(0.1), Array.from({length:20},(_,i)=>i)), null);
  assert.equal(api.spearmanCorrelation([1,1], [1,2]), null);
  assert.equal(api.pearsonCorrelation([1,NaN], [1,2]), null);
});

test('pooled coefficients are calculated from all pairs, not average season correlations', () => {
  const records = [0,1].map(group => {
    const raw = Array.from({length:20}, (_,i) => i + group * 20);
    const final = raw.map((_,i) => i + (group ? 20 : 90));
    const snapshot = {raw, adjusted:raw, rank:raw, remainingRank:raw};
    return {year:2004+group, final, snapshots:Array(38).fill(snapshot)};
  });
  const result = api.earlySeasonSeries(records, 'final');
  const expected = api.pearsonCorrelation(records.flatMap(r=>r.snapshots[0].raw), records.flatMap(r=>r.final));
  close(result.pooled[0].raw, expected);
  assert.ok(result.pooled[0].raw < 0);
  result.individual.forEach(season => close(season.values[0].raw, 1));
});

test('archive contains a fixed completed cohort and matches current model inputs', () => {
  assert.equal(data.seasons.length, 22);
  assert.equal(data.seasons[0].year, 2004);
  assert.equal(data.seasons.at(-1).year, 2025);
  for (const record of data.seasons) {
    assert.equal(record.teams.length, 20);
    assert.equal(record.snapshots.length, 38);
    assert.deepEqual(Array.from(record.snapshots[37].raw), Array.from(record.final));
    for (const snapshot of record.snapshots)
      for (const key of ['raw','adjusted','rank','remainingRank']) {
        assert.equal(snapshot[key].length, 20);
        assert.ok(snapshot[key].every(Number.isFinite));
      }
  }
  const page = loadPage('analysis.html');
  for (const year of [2004,2025]) {
    for (const m of [1,10,38]) {
      page.context.year = year; page.context.matches = m;
      const table = page.run('adjustedTable(DATA.seasons.find(s=>s.y===year),matches,2)');
      const record = data.seasons.find(s=>s.year===year);
      record.teams.forEach((name, i) => {
        const club = table.find(t=>t.name===name);
        close(record.snapshots[m-1].adjusted[i], club.p + club.correction);
      });
    }
  }
});

test('final and remaining views retain the same cohort and use the intended targets', () => {
  const final = api.earlySeasonSeries(data.seasons, 'final');
  const remaining = api.earlySeasonSeries(data.seasons, 'remaining');
  assert.equal(final.pooled.length, 38);
  assert.equal(remaining.pooled.length, 37);
  assert.ok(final.pooled.concat(remaining.pooled).every(row=>row.clubs===440 && row.seasons===22));
  close(final.pooled[37].raw, 1); close(final.pooled[37].rank, 1);
  close(final.pooled[4].raw, 0.6468907621626014);
  const m=19, x=data.seasons.flatMap(r=>r.snapshots[m-1].raw.map(p=>p/m));
  const y=data.seasons.flatMap(r=>r.final.map((p,i)=>(p-r.snapshots[m-1].raw[i])/(38-m)));
  close(remaining.pooled[m-1].raw, api.pearsonCorrelation(x,y));
});

test('page switches targets and filters, translates and exports both scopes', () => {
  const page=loadPage('early-season.html');
  assert.match(page.element('early-summary').textContent, /22 seasons/);
  assert.equal(page.run('earlyResult.pooled.length'),38);
  page.element('target-remaining').listeners.click[0]();
  assert.equal(page.run('earlyResult.pooled.length'),37);
  assert.equal(page.element('target-remaining').getAttribute('aria-pressed'),'true');
  page.element('show-seasons').checked=true;
  page.run('draw()');
  assert.match(page.element('early-points-chart').innerHTML, /stroke-opacity="0.2"/);
  page.run('setLanguage("it")');
  assert.match(page.element('points-title').textContent,/partite rimanenti/);
  page.context.captured=null;
  page.run('downloadCSV=(rows)=>{captured=rows};exportEarlySeason()');
  assert.equal(page.context.captured.length,1+37*23);
  assert.equal(page.context.captured[1][2], 'remaining');
  page.element('first-season').value='2025';page.element('last-season').value='2004';
  page.run('draw()');
  assert.equal(page.element('early-results').hidden,true);
  assert.equal(page.element('export').disabled,true);
  assert.equal(page.run('earlyResult'),null);
});

test('current-season marker uses the common completed match count and updates without changing the cohort', () => {
  const page=loadPage('early-season.html');
  assert.equal(page.run('currentSeasonMarker().matches'),12);
  assert.match(page.element('early-points-chart').innerHTML,/current-season-marker/);
  page.run('DATA.seasons[0].matches=DATA.seasons[0].matches.slice(0,0);draw()');
  assert.equal(page.run('currentSeasonMarker()'),null);
  assert.doesNotMatch(page.element('early-points-chart').innerHTML,/current-season-marker/);
  assert.equal(page.run('earlyResult.pooled[0].clubs'),440);
});

test('fitted axes enclose all visible curves and preserve coefficients', () => {
  const page=loadPage('early-season.html');
  const before=page.run('earlyResult.pooled[12].raw');
  page.element('points-scale').listeners.click[0]();
  assert.equal(page.element('points-scale').getAttribute('aria-pressed'),'true');
  assert.equal(page.element('rank-scale').getAttribute('aria-pressed'),'false');
  const range=page.run("earlyAxisRange(['raw','adjusted'],earlyResult,false,true)");
  assert.ok(range.min>-1 && range.max<=1);
  page.context.bounds=range;
  assert.equal(page.run("earlyResult.pooled.every(r=>['raw','adjusted'].every(k=>r[k]===null || r[k]>=bounds.min-1e-12 && r[k]<=bounds.max+1e-12))"),true);
  const all=page.run("earlyAxisRange(['raw','adjusted'],earlyResult,true,true)");
  page.context.bounds=all;
  assert.equal(page.run("earlyResult.individual.every(s=>s.values.every(r=>['raw','adjusted'].every(k=>r[k]===null || r[k]>=bounds.min-1e-12 && r[k]<=bounds.max+1e-12)))"),true);
  assert.equal(page.run('earlyResult.pooled[12].raw'),before);
  page.run('setLanguage("it")');
  assert.match(page.element('points-scale').textContent,/intero asse/);
  page.element('points-scale').listeners.click[0]();
  assert.equal(page.element('points-scale').getAttribute('aria-pressed'),'false');
});

test('fitting final-points axes with individual seasons narrows the range without clipping curves', () => {
  const page=loadPage('early-season.html');
  const range=page.run("earlyAxisRange(['raw','adjusted'],earlyResult,true,true)");
  assert.ok(range.min>-1, `Fitted minimum unexpectedly equals ${range.min}`);
  assert.equal(range.max,1);
  page.context.bounds=range;
  assert.equal(page.run("earlyResult.individual.every(s=>s.values.every(row=>['raw','adjusted'].every(key=>row[key]===null || row[key]>=bounds.min-1e-12 && row[key]<=bounds.max+1e-12)))"),true);
});
