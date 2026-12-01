#!/usr/bin/env node
// Walk-forward comparison: each season calibrates on earlier completed seasons only.
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "analysis.html"), "utf8");
const data = JSON.parse(
  html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
// Use the same name canonicalization as the website.
const common = fs.readFileSync(path.join(root, "src/common.js"), "utf8");
const canonSource = common.slice(
  common.indexOf("const CANON"),
  common.indexOf("function pointsForScore"),
);
const source = fs.readFileSync(path.join(root, "src/schedule.js"), "utf8");
const api = vm.runInNewContext(
  canonSource +
    "\n" +
    fs.readFileSync(path.join(root, "src/prior-calibration.js"), "utf8") +
    "\n" +
    source +
    "\n({fitDavidson,davidsonProbabilities,seasonPrior,rollingPriorSettings,PRIOR_WINDOW_SEASONS,MIN_CALIBRATION_SEASONS});",
);
function evaluate(seasons, config) {
  const groups = {
    all: { n: 0, loss: 0, brier: 0 },
    early: { n: 0, loss: 0, brier: 0 },
    later: { n: 0, loss: 0, brier: 0 },
    opening: { n: 0, loss: 0, brier: 0 },
    entrantEarly: { n: 0, loss: 0, brier: 0 },
  };
  for (const season of seasons) {
    const prior = config
      ? api.seasonPrior(
          season,
          data.seasons,
          config === "rolling"
            ? undefined
            : config === "fixed"
              ? season.y <= 2015
                ? { carryover: 0.75, innovationVariance: 0.5 }
                : { carryover: 1, innovationVariance: 0.5 }
              : config,
        )
      : null;
    const previous = data.seasons.find((item) => item.y === season.y - 1);
    // Entrants means absent from the immediately preceding roster, not a claim about promotion source.
    const oldNames = new Set(previous?.teams || []);
    const counts = Array(season.teams.length).fill(0);
    let parameters;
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
        { prior, initialParameters: parameters },
      );
      if (!model.converged) throw Error(`No convergence ${season.y} ${start}`);
      for (let index = start; index < end; index++) {
        const [, home, away, hg, ag] = season.matches[index];
        const outcome = hg > ag ? 0 : hg === ag ? 1 : 2;
        const probabilities = api.davidsonProbabilities(
          model.strengths[home] - model.strengths[away] + model.homeAdvantage,
          model.logDraw,
        );
        const loss = -Math.log(probabilities[outcome]);
        const brier = probabilities.reduce(
          (sum, value, outcomeIndex) =>
            sum + (value - (outcomeIndex === outcome ? 1 : 0)) ** 2,
          0,
        );
        // Both clubs must be within their first five appearances: early matches, not scheduled round labels.
        const early = counts[home] < 5 && counts[away] < 5;
        const keys = ["all", early ? "early" : "later"];
        if (counts[home] === 0 && counts[away] === 0) keys.push("opening");
        if (
          early &&
          previous &&
          (!oldNames.has(season.teams[home]) ||
            !oldNames.has(season.teams[away]))
        )
          keys.push("entrantEarly");
        for (const key of keys) {
          groups[key].n++;
          groups[key].loss += loss;
          groups[key].brier += brier;
        }
        counts[home]++;
        counts[away]++;
      }
      parameters = model.parameters;
      start = end;
    }
  }
  return Object.fromEntries(
    Object.entries(groups).map(([key, value]) => [
      key,
      {
        matches: value.n,
        logLoss: value.loss / value.n,
        brier: value.brier / value.n,
      },
    ]),
  );
}
const periods = {
  "2004–2015": data.seasons.filter(
    (season) => season.y >= 2004 && season.y <= 2015,
  ),
  "2016–2025": data.seasons.filter(
    (season) => season.y >= 2016 && season.y <= 2025,
  ),
};
const current = data.seasons.at(-1);
const report = {
  description:
    "Walk-forward historical-prior evaluation. Each target season selects settings using only up to ten earlier completed seasons; no fixed 2015 cutoff. These historical benchmarks were examined during earlier model work and are not pristine untouched test sets.",
  selectionRule:
    "Minimize pooled early-match log loss in the latest ten completed prior seasons; require pooled full-season loss no worse than neutral priors. At least three prior-bearing seasons with valid cached scores are required. Otherwise use carryover 0.75 and innovation variance 0.5.",
  priorInformation:
    "Preseason settings and strength priors are fixed before the target season starts. Candidate forecasts used for calibration exclude same-date/later results and use only earlier-season priors. Historical score inputs are fingerprinted.",
  dataSha256: createHash("sha256")
    .update(JSON.stringify(data.seasons))
    .digest("hex"),
  modelSha256: createHash("sha256").update(source).digest("hex"),
  currentSeason: current.y,
  currentSettings: api.rollingPriorSettings(current, data.seasons),
  settingsBySeason: Object.fromEntries(
    data.seasons.map((season) => [
      season.y,
      api.rollingPriorSettings(season, data.seasons),
    ]),
  ),
  periods: Object.fromEntries(
    Object.entries(periods).map(([label, seasons]) => [
      label,
      {
        neutral: evaluate(seasons, null),
        fixed: evaluate(seasons, "fixed"),
        rolling: evaluate(seasons, "rolling"),
      },
    ]),
  ),
};
console.log(JSON.stringify(report, null, 2));
