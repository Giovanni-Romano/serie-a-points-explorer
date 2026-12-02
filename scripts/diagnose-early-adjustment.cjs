// Descriptive paired diagnostics on the same historical inputs as the website.
// This does not tune the correction, estimate confidence bands, or change the model.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('src/early-season-data.js');
const data = vm.runInNewContext(source + '\nEARLY_SEASON_DATA');
const api = vm.runInNewContext(read('src/early-season-math.js') + '\n({pearsonCorrelation,earlySeasonSeries})');
const mean = values => values.reduce((a,b)=>a+b,0)/values.length;
const covariance = (a,b) => {const ma=mean(a),mb=mean(b);return mean(a.map((v,i)=>(v-ma)*(b[i]-mb)));};
const sd = a => Math.sqrt(covariance(a,a));
const residual = (y,x) => {const beta=covariance(x,y)/covariance(x,x),mx=mean(x),my=mean(y);return y.map((v,i)=>v-my-beta*(x[i]-mx));};
const outcomes = {};
for (const outcome of ['final','remaining']) {
  const series = api.earlySeasonSeries(data.seasons,outcome);
  const horizons = series.pooled.map(row=>{
    const p=data.seasons.flatMap(s=>s.snapshots[row.m-1].raw);
    const c=data.seasons.flatMap(s=>s.snapshots[row.m-1].adjusted.map((v,i)=>v-s.snapshots[row.m-1].raw[i]));
    const y=data.seasons.flatMap(s=>s.final.map((v,i)=>outcome==='final'?v:(v-s.snapshots[row.m-1].raw[i])/(38-row.m)));
    const a=p.map((v,i)=>v+c[i]);
    const seasons=series.individual.map(s=>({year:s.year,delta:s.values[row.m-1].adjusted-s.values[row.m-1].raw}));
    const reconstructed=(covariance(p,y)+covariance(c,y))/Math.sqrt((covariance(p,p)+2*covariance(p,c)+covariance(c,c))*covariance(y,y));
    if (Math.abs(reconstructed-row.adjusted)>1e-10) throw Error('Covariance decomposition mismatch');
    return {matches:row.m,raw:row.raw,adjusted:row.adjusted,delta:row.adjusted-row.raw,
      sdRawPoints:sd(p),sdCorrectionPoints:sd(c),meanCorrection:mean(c),rawAdjustedCorrelation:api.pearsonCorrelation(p,a),
      correctionTargetCorrelation:api.pearsonCorrelation(c,y),partialCorrectionTargetCorrelation:api.pearsonCorrelation(residual(c,p),residual(y,p)),
      varianceRaw:covariance(p,p),varianceCorrection:covariance(c,c),covarianceRawCorrection:covariance(p,c),covarianceRawTarget:covariance(p,y),covarianceCorrectionTarget:covariance(c,y),varianceTarget:covariance(y,y),
      seasonsImproved:seasons.filter(s=>s.delta>0).length,seasonDeltas:seasons};
  });
  const comparable=horizons.filter(row=>row.matches<=37);
  outcomes[outcome]={meanDeltaAcrossMatches1to37:mean(comparable.map(row=>row.delta)),positiveHorizons:comparable.filter(row=>row.delta>0).length,totalHorizons:comparable.length,horizons};
}
const report={inputSha256:crypto.createHash('sha256').update(source).digest('hex'),firstSeason:data.seasons[0].year,lastSeason:data.seasons.at(-1).year,seasons:data.seasons.length,clubSeasons:data.seasons.length*20,adjustment:'Before each match; unchanged',interpretation:'Descriptive historical diagnostics; no uncertainty intervals or model selection.',outcomes};
fs.writeFileSync(path.join(root,'docs/early-season-adjustment-diagnostics.json'),JSON.stringify(report,null,2)+'\n');
for(const [outcome,result] of Object.entries(outcomes)) {
 console.log(outcome,JSON.stringify({meanDelta:result.meanDeltaAcrossMatches1to37,positiveHorizons:result.positiveHorizons}));
 console.table(result.horizons.filter(r=>[5,10,13,19,30,37].includes(r.matches)).map(r=>({m:r.matches,raw:r.raw.toFixed(5),adjusted:r.adjusted.toFixed(5),delta:r.delta.toFixed(5),sdP:r.sdRawPoints.toFixed(3),sdC:r.sdCorrectionPoints.toFixed(3),rawAdjusted:r.rawAdjustedCorrelation.toFixed(5),partial:r.partialCorrectionTargetCorrelation?.toFixed(4),seasonsImproved:r.seasonsImproved})));
}
