#!/usr/bin/env node
// Reproducible, date-blocked out-of-sample diagnostic. No external dependencies.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "analysis.html"), "utf8");
const data = JSON.parse(
  html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const common = fs.readFileSync(path.join(root, "src/common.js"), "utf8");
const canonSource = common.slice(
  common.indexOf("const CANON"),
  common.indexOf("function pointsForScore"),
);
const api = vm.runInNewContext(
  canonSource +
    "\n" +
    fs.readFileSync(path.join(root, "src/prior-calibration.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "src/schedule.js"), "utf8") +
    "\n({fitDavidson,davidsonProbabilities,seasonPrior});",
);
const seasons = data.seasons.filter(
  (season) => season.y >= 2004 && season.y <= 2025,
);
const penalties = [0.5, 1, 2]; // Sensitivity checks, not hyperparameter selection on the evaluation period.
const evaluate = (penalty) => {
  const groups = {
    "2004–2015": {
      count: 0,
      logLoss: 0,
      brier: 0,
      baselineLogLoss: 0,
      baselineBrier: 0,
    },
    "2016–2025": {
      count: 0,
      logLoss: 0,
      brier: 0,
      baselineLogLoss: 0,
      baselineBrier: 0,
    },
  };
  let maxGradient = 0;
  for (const season of seasons) {
    const group = groups[season.y <= 2015 ? "2004–2015" : "2016–2025"];
    const prior = api.seasonPrior(season, data.seasons);
    let parameters;
    const outcomes = [1, 1, 1]; // Laplace-smoothed home/draw/away frequencies from earlier dates only.
    for (let start = 0; start < season.matches.length;) {
      let end = start;
      while (
        end < season.matches.length &&
        season.matches[end][0] === season.matches[start][0]
      )
        end++;
      const model = api.fitDavidson(
        season.teams.length,
        season.matches.slice(0, start),
        { penalty, initialParameters: parameters, prior },
      );
      if (!model.converged)
        throw Error(`Fit did not converge: ${season.y} ${start}`);
      maxGradient = Math.max(maxGradient, model.gradientNorm);
      const baseline = outcomes.map(
        (value) => value / outcomes.reduce((sum, value) => sum + value, 0),
      );
      for (let index = start; index < end; index++) {
        const [, home, away, homeGoals, awayGoals] = season.matches[index];
        const actual =
          homeGoals > awayGoals ? 0 : homeGoals === awayGoals ? 1 : 2;
        const probability = api.davidsonProbabilities(
          model.strengths[home] - model.strengths[away] + model.homeAdvantage,
          model.logDraw,
        );
        group.count++;
        group.logLoss -= Math.log(probability[actual]);
        group.baselineLogLoss -= Math.log(baseline[actual]);
        for (let outcome = 0; outcome < 3; outcome++) {
          group.brier +=
            (probability[outcome] - (outcome === actual ? 1 : 0)) ** 2;
          group.baselineBrier +=
            (baseline[outcome] - (outcome === actual ? 1 : 0)) ** 2;
        }
      }
      // Same-date results become available only after every prediction on that date.
      for (let index = start; index < end; index++) {
        const match = season.matches[index];
        outcomes[match[3] > match[4] ? 0 : match[3] === match[4] ? 1 : 2]++;
      }
      parameters = model.parameters;
      start = end;
    }
  }
  return {
    penalty,
    maxGradient,
    periods: Object.fromEntries(
      Object.entries(groups).map(([period, group]) => [
        period,
        {
          matches: group.count,
          logLoss: group.logLoss / group.count,
          brier: group.brier / group.count,
          baselineLogLoss: group.baselineLogLoss / group.count,
          baselineBrier: group.baselineBrier / group.count,
        },
      ]),
    ),
  };
};
console.log(
  JSON.stringify(
    {
      description:
        "Pre-match predictions using historical priors from completed earlier seasons and results on earlier dates only. Lower log loss and multiclass Brier score are better. Baseline: earlier-date season W/D/L frequencies, add-one smoothing. No predictions are scored in sample; ex-post is deliberately not evaluated as a forecast.",
      dataSha256: createHash("sha256")
        .update(JSON.stringify(data.seasons))
        .digest("hex"),
      modelSha256: createHash("sha256")
        .update(fs.readFileSync(path.join(root, "src/schedule.js")))
        .digest("hex"),
      seasons: seasons.length,
      results: penalties.map(evaluate),
    },
    null,
    2,
  ),
);
