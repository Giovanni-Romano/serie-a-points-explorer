// Pure descriptive statistics. All clubs stay paired across predictors and outcomes.
function pearsonCorrelation(x, y) {
  if (x.length !== y.length || x.length < 2 ||
      !x.every(Number.isFinite) || !y.every(Number.isFinite)) return null;
  if ([x, y].some(values => values.every(value => value === values[0]))) return null;
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const mx = mean(x), my = mean(y);
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < x.length; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    xx += dx * dx; yy += dy * dy; xy += dx * dy;
  }
  if (!xx || !yy) return null;
  return Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
}
function averageRanks(values) {
  const order = values.map((value, i) => ({value, i})).sort((a, b) => a.value - b.value);
  const ranks = Array(values.length);
  for (let start = 0; start < order.length;) {
    let end = start + 1;
    while (end < order.length && order[end].value === order[start].value) end++;
    for (let i = start; i < end; i++) ranks[order[i].i] = (start + end + 1) / 2;
    start = end;
  }
  return ranks;
}
function spearmanCorrelation(x, y) {
  if (x.length !== y.length || !x.every(Number.isFinite) || !y.every(Number.isFinite)) return null;
  return pearsonCorrelation(averageRanks(x), averageRanks(y));
}
// Points, goal difference, goals scored; names never break statistical ties.
function standingRanks(clubs) {
  const compare = (a, b) => b.p - a.p || b.gd - a.gd || b.gf - a.gf;
  const order = clubs.map((club, i) => ({...club, i})).sort(compare);
  const ranks = Array(clubs.length);
  for (let start = 0; start < order.length;) {
    let end = start + 1;
    while (end < order.length && compare(order[start], order[end]) === 0) end++;
    for (let i = start; i < end; i++) ranks[order[i].i] = (start + end + 1) / 2;
    start = end;
  }
  return ranks;
}
// Used by the offline builder only; schedule functions are not shipped on this page.
function buildEarlySeasonRecord(season) {
  const n = season.teams.length, total = 2 * (n - 1);
  if (n !== 20 || season.matches.length !== n * (n - 1)) return null;
  const end = buildTable(season, total);
  if (!end) return null;
  const aligned = table => season.teams.map(name => table.find(club => club.name === name));
  const final = aligned(end).map(club => ({p:club.p, gd:club.gf - club.ga, gf:club.gf}));
  const snapshots = [];
  for (let m = 1; m <= total; m++) {
    const early = aligned(adjustedTable(season, m, 2));
    const raw = early.map(club => club.p);
    snapshots.push({
      raw,
      adjusted: early.map(club => club.p + club.correction),
      rank: standingRanks(early.map(club => ({p:club.p, gd:club.gf - club.ga, gf:club.gf}))),
      remainingRank: standingRanks(early.map((club, i) => ({p:final[i].p - club.p, gd:final[i].gd - (club.gf - club.ga), gf:final[i].gf - club.gf}))),
    });
  }
  return {year:season.y, teams:season.teams, final:final.map(club => club.p), snapshots};
}
function earlySeasonSeries(records, outcome) {
  if (!['final', 'remaining'].includes(outcome)) throw Error('Unknown outcome');
  const length = outcome === 'final' ? 38 : 37;
  const valuesAt = (record, m) => {
    const snapshot = record.snapshots[m - 1];
    return {
      raw:snapshot.raw.map(p => outcome === 'remaining' ? p / m : p),
      adjusted:snapshot.adjusted.map(p => outcome === 'remaining' ? p / m : p),
      rank:snapshot.rank,
      target:record.final.map((p, i) => outcome === 'remaining' ? (p - snapshot.raw[i]) / (38 - m) : p),
      targetRank:outcome === 'remaining' ? snapshot.remainingRank : record.snapshots[37].rank,
    };
  };
  const correlate = (subset, m) => {
    const rows = subset.map(record => valuesAt(record, m));
    const collect = key => rows.flatMap(row => row[key]);
    const target = collect('target');
    return {m, raw:pearsonCorrelation(collect('raw'), target), adjusted:pearsonCorrelation(collect('adjusted'), target), rank:spearmanCorrelation(collect('rank'), collect('targetRank')), seasons:subset.length, clubs:target.length};
  };
  return {
    pooled:Array.from({length}, (_, i) => correlate(records, i + 1)),
    individual:records.map(record => ({year:record.year, values:Array.from({length}, (_, i) => correlate([record], i + 1))})),
  };
}
