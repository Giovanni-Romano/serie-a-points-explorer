let earlyOutcome = 'final';
let earlyResult = null;
const earlyResultCache = new Map();
const fittedEarlyAxes = new Set();
const earlyMetrics = {
  raw:{label:'Unadjusted points', color:'var(--historical)'},
  adjusted:{label:'Adjusted points · Before each match', color:'var(--accent)'},
  rank:{label:'Standing position', color:'var(--raw)'},
};
function earlyAxisRange(keys, result, showSeasons, fitted) {
  if (!fitted) return {min:-1, max:1, step:0.5};
  const rows = result.pooled.concat(showSeasons ? result.individual.flatMap(season => season.values) : []);
  const values = rows.flatMap(row => keys.map(key => row[key])).filter(Number.isFinite);
  if (!values.length) return {min:-1, max:1, step:0.5};
  const low = Math.min(...values), high = Math.max(...values);
  const pad = Math.max(0.02, (high - low) * 0.04);
  const desired = (Math.min(1, high + pad) - Math.max(-1, low - pad)) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(desired));
  // Round the tick step down so nice ticks cannot expand a fitted axis back to the full range.
  const step = [1, 2, 2.5, 5, 10].filter(value => value <= desired / magnitude).at(-1) * magnitude;
  return {min:Math.max(-1, Math.floor((low - pad) / step) * step), max:Math.min(1, Math.ceil((high + pad) / step) * step), step};
}
function currentSeasonMarker() {
  const season = DATA.seasons?.find(season => season.y === CURRENT_YEAR);
  if (!season?.matches.length) return null;
  const counts = gameCounts(season);
  return {year:season.y, matches:Math.min(...counts), max:Math.max(...counts)};
}
function renderEarlyChart(id, keys, result, showSeasons) {
  const left = 64, right = 970, top = 30, bottom = 390;
  const last = result.pooled.length;
  const x = m => left + (m - 1) / (last - 1) * (right - left);
  const range = earlyAxisRange(keys, result, showSeasons, fittedEarlyAxes.has(id));
  const y = r => bottom - (r - range.min) / (range.max - range.min) * (bottom - top);
  let svg = '';
  const ticks = [];
  for (let tick = range.min; tick < range.max - range.step / 100; tick += range.step) ticks.push(tick);
  ticks.push(range.max);
  const digits = Math.max(1, -Math.floor(Math.log10(range.step)) + (String(range.step).includes('25') ? 1 : 0));
  for (const tick of ticks)
    svg += `<line class="chart-grid" x1="${left}" x2="${right}" y1="${y(tick)}" y2="${y(tick)}"/><text x="${left - 14}" y="${y(tick) + 5}" text-anchor="end" font-size="14">${number(Math.abs(tick) < 1e-12 ? 0 : tick, digits)}</text>`;
  for (const m of [1, 5, 10, 15, 20, 25, 30, 35, last])
    svg += `<text x="${x(m)}" y="${bottom + 25}" text-anchor="middle" font-size="14">${m}</text>`;
  svg += `<text x="${left}" y="17" font-size="13">${t(keys.includes('rank') ? 'Spearman correlation' : 'Pearson correlation')}</text><text x="${(left + right) / 2}" y="${bottom + 62}" text-anchor="middle" font-size="14">${t('Matches played per club')}</text>`;
  const marker = currentSeasonMarker();
  if (marker && marker.matches >= 1 && marker.matches <= last) {
    const description = t('{season}: {matches} matches completed by every club', {season:label(marker.year), matches:marker.matches});
    svg += `<line class="current-season-marker" x1="${x(marker.matches)}" x2="${x(marker.matches)}" y1="${top}" y2="${bottom}" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="6 5"><title>${escapeHTML(description)}</title></line>`;
  }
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
  const marker = currentSeasonMarker();
  for (const item of document.querySelectorAll('.current-marker-key')) item.hidden = !marker || marker.matches < 1 || marker.matches > earlyResult.pooled.length;
  for (const item of document.querySelectorAll('.current-season-label'))
    item.textContent = marker ? t(marker.matches === marker.max ? '{season} · {matches} matches per club' : '{season} · at least {matches} matches per club', {season:label(marker.year), matches:marker.matches}) : '';
  for (const [button, chart] of [['points-scale','early-points-chart'], ['rank-scale','early-rank-chart']]) {
    $(button).setAttribute('aria-pressed', String(fittedEarlyAxes.has(chart)));
    $(button).textContent = t(fittedEarlyAxes.has(chart) ? 'Use full y-axis' : 'Fit y-axis to data');
  }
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
for (const [button, chart] of [['points-scale','early-points-chart'], ['rank-scale','early-rank-chart']])
  $(button).addEventListener('click', () => {
    if (fittedEarlyAxes.has(chart)) fittedEarlyAxes.delete(chart); else fittedEarlyAxes.add(chart);
    draw();
  });
$('refresh').onclick = refresh;
draw();
updateFeedStatus();
refresh();
setInterval(refresh, 3600000);
