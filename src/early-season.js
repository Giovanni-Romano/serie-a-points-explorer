let earlyOutcome = 'final';
let earlyResult = null;
const earlyResultCache = new Map();
const earlyMetrics = {
  raw:{label:'Unadjusted points', color:'var(--historical)'},
  adjusted:{label:'Adjusted points · Before each match', color:'var(--accent)'},
  rank:{label:'Standing position', color:'var(--raw)'},
};
function renderEarlyChart(id, keys, result, showSeasons) {
  const left = 64, right = 970, top = 30, bottom = 390;
  const last = result.pooled.length;
  const x = m => left + (m - 1) / (last - 1) * (right - left);
  const y = r => bottom - (r + 1) / 2 * (bottom - top);
  let svg = '';
  for (const tick of [-1, -0.5, 0, 0.5, 1])
    svg += `<line class="chart-grid" x1="${left}" x2="${right}" y1="${y(tick)}" y2="${y(tick)}"/><text x="${left - 14}" y="${y(tick) + 5}" text-anchor="end" font-size="14">${number(tick, 1)}</text>`;
  for (const m of [1, 5, 10, 15, 20, 25, 30, 35, last])
    svg += `<text x="${x(m)}" y="${bottom + 25}" text-anchor="middle" font-size="14">${m}</text>`;
  svg += `<text x="${left}" y="17" font-size="13">${t(keys.includes('rank') ? 'Spearman correlation' : 'Pearson correlation')}</text><text x="${(left + right) / 2}" y="${bottom + 62}" text-anchor="middle" font-size="14">${t('Matches played per club')}</text>`;
  const path = (values, key) => {
    let connected = false;
    return values.map(row => {
      if (row[key] === null) {connected = false; return '';}
      const part = `${connected ? 'L' : 'M'}${x(row.m)},${y(row[key])}`;
      connected = true; return part;
    }).join(' ');
  };
  if (showSeasons)
    for (const season of result.individual)
      for (const key of keys)
        svg += `<path d="${path(season.values, key)}" fill="none" stroke="${earlyMetrics[key].color}" stroke-width="1" stroke-opacity="0.2"><title>${escapeHTML(label(season.year) + ' · ' + t(earlyMetrics[key].label))}</title></path>`;
  for (const key of keys) {
    svg += `<path d="${path(result.pooled, key)}" fill="none" stroke="${earlyMetrics[key].color}" stroke-width="3"/>`;
    for (const row of result.pooled) {
      if (row[key] === null) continue;
      const tip = t('{metric} · {matches} matches: {value}', {metric:t(earlyMetrics[key].label), matches:row.m, value:number(row[key], 3)});
      svg += `<circle cx="${x(row.m)}" cy="${y(row[key])}" r="3.5" fill="${earlyMetrics[key].color}" data-tip="${escapeHTML(tip)}"/>`;
    }
  }
  $(id).innerHTML = svg;
  wireTips($(id));
}
function draw() {
  const first = Number($('first-season').value), last = Number($('last-season').value);
  for (const outcome of ['final', 'remaining'])
    $('target-' + outcome).setAttribute('aria-pressed', String(earlyOutcome === outcome));
  $('outcome-description').textContent = t(earlyOutcome === 'final'
    ? 'How closely do early results relate to the final season? The final total includes the matches already played.'
    : 'How closely do early results relate to performance in the remaining matches? For each club, the two sets of matches do not overlap.');
  const records = EARLY_SEASON_DATA.seasons.filter(record => record.year >= first && record.year <= last);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first > last || !records.length) {
    $('early-error').textContent = t('Choose a first season no later than the last season.');
    $('early-error').hidden = false;
    $('early-results').hidden = true;
    $('early-summary').textContent = '';
    $('export').disabled = true;
    earlyResult = null;
    return;
  }
  const cacheKey = `${first}:${last}:${earlyOutcome}`;
  if (!earlyResultCache.has(cacheKey)) earlyResultCache.set(cacheKey, earlySeasonSeries(records, earlyOutcome));
  earlyResult = earlyResultCache.get(cacheKey);
  $('early-error').hidden = true;
  $('early-results').hidden = false;
  $('export').disabled = false;
  $('early-summary').textContent = t(records.length === 1 ? '{seasons} season · {clubs} club-seasons · {first} to {last}' : '{seasons} seasons · {clubs} club-seasons · {first} to {last}', {seasons:records.length, clubs:number(records.length * 20), first:label(records[0].year), last:label(records.at(-1).year)});
  $('points-title').textContent = t(earlyOutcome === 'final' ? 'Early points and final points' : 'Early points and remaining-match points per game');
  $('rank-title').textContent = t(earlyOutcome === 'final' ? 'Early standing and final standing' : 'Early standing and remaining-match ranking');
  const showSeasons = $('show-seasons').checked;
  for (const item of document.querySelectorAll('.individual-key')) item.hidden = !showSeasons;
  renderEarlyChart('early-points-chart', ['raw', 'adjusted'], earlyResult, showSeasons);
  renderEarlyChart('early-rank-chart', ['rank'], earlyResult, showSeasons);
  $('early-rows').innerHTML = earlyResult.pooled.map(row => `<tr><td class="rank">${row.m}</td>${['raw', 'adjusted', 'rank'].map(key => `<td>${row[key] === null ? '—' : number(row[key], 3)}</td>`).join('')}<td>${number(row.clubs)}</td></tr>`).join('');
}
function exportEarlySeason() {
  if (!earlyResult) return;
  const rows = [['scope', 'season', 'outcome', 'matches_per_club', 'raw_points_pearson', 'prematch_adjusted_points_pearson', 'standing_spearman', 'seasons', 'club_seasons']];
  const append = (scope, year, values) => {
    for (const row of values) rows.push([scope, year, earlyOutcome, row.m, row.raw ?? '', row.adjusted ?? '', row.rank ?? '', row.seasons, row.clubs]);
  };
  append('pooled', '', earlyResult.pooled);
  for (const record of earlyResult.individual) append('season', label(record.year), record.values);
  downloadCSV(rows, 'serie-a-early-season-correlations.csv');
}
const earlyYears = EARLY_SEASON_DATA.seasons.map(record => record.year);
for (const id of ['first-season', 'last-season']) {
  $(id).innerHTML = earlyYears.map(year => `<option value="${year}">${label(year)}</option>`).join('');
  $(id).value = String(id === 'first-season' ? earlyYears[0] : earlyYears.at(-1));
  $(id).addEventListener('change', draw);
}
$('show-seasons').addEventListener('change', draw);
for (const outcome of ['final', 'remaining'])
  $('target-' + outcome).addEventListener('click', () => {earlyOutcome = outcome; draw();});
$('export').onclick = exportEarlySeason;
draw();
