const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const api = vm.runInNewContext(
  fs.readFileSync(path.resolve(__dirname, "../src/schedule.js"), "utf8") +
    "\n({davidsonProbabilities,davidsonObjective,fitDavidson,expectedPoints,balancedExpectedPoints,fixtureCorrections,scheduleCorrections});",
);
const { loadPage } = require("./helpers.cjs");
const close = (actual, expected, tolerance = 1e-8) =>
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${actual} != ${expected}`,
  );
const fixture = (date, home, away, homeGoals, awayGoals) => [
  date,
  home,
  away,
  homeGoals,
  awayGoals,
];
const season = () => ({
  teams: ["A", "B", "C", "D"],
  matches: [
    fixture("2020-08-01", 0, 1, 2, 0),
    fixture("2020-08-01", 2, 3, 1, 1),
    fixture("2020-08-08", 0, 2, 0, 1),
    fixture("2020-08-08", 1, 3, 3, 0),
    fixture("2020-08-15", 3, 0, 0, 2),
    fixture("2020-08-15", 2, 1, 2, 2),
  ],
});

test("Davidson probabilities normalize, handle draws and remain finite at extremes", () => {
  for (const difference of [-2000, -10, 0, 10, 2000]) {
    for (const logDraw of [-2000, -1, 0, 2, 2000]) {
      const p = api.davidsonProbabilities(difference, logDraw);
      close(
        p.reduce((a, b) => a + b, 0),
        1,
      );
      assert.ok(
        p.every((value) => Number.isFinite(value) && value >= 0 && value <= 1),
      );
      const reverse = api.davidsonProbabilities(-difference, logDraw);
      close(p[0], reverse[2]);
      close(p[1], reverse[1]);
    }
  }
  for (const value of api.davidsonProbabilities(0, 0)) close(value, 1 / 3);
  assert.ok(
    api.davidsonProbabilities(0, 1)[1] > api.davidsonProbabilities(0, 0)[1],
  );
});

test("analytic likelihood gradient and Hessian agree with finite differences", () => {
  const parameters = [0.6, -0.4, 0.2, -0.1, 0.3, -0.5],
    epsilon = 1e-5;
  const matches = season().matches;
  const objective = api.davidsonObjective(parameters, 4, matches);
  for (let column = 0; column < parameters.length; column++) {
    const upper = parameters.slice(),
      lower = parameters.slice();
    upper[column] += epsilon;
    lower[column] -= epsilon;
    const high = api.davidsonObjective(upper, 4, matches),
      low = api.davidsonObjective(lower, 4, matches);
    close(
      objective.gradient[column],
      (high.loss - low.loss) / (2 * epsilon),
      1e-7,
    );
    for (let row = 0; row < parameters.length; row++)
      close(
        objective.hessian[row][column],
        (high.gradient[row] - low.gradient[row]) / (2 * epsilon),
        1e-7,
      );
  }
});

test("regularized fits converge with empty, disconnected, all-draw and separated data", () => {
  const cases = [
    [],
    [fixture("2020-08-01", 0, 1, 4, 0)],
    season().matches,
    Array.from({ length: 20 }, (_, index) =>
      fixture("2020-08-01", index % 2, 3 - (index % 2), 0, 0),
    ),
    Array.from({ length: 20 }, () => fixture("2020-08-01", 0, 1, 3, 0)),
  ];
  for (const matches of cases) {
    const model = api.fitDavidson(4, matches);
    assert.equal(model.converged, true);
    assert.ok(model.parameters.every(Number.isFinite));
    assert.ok(model.gradientNorm < 1e-6);
    close(
      model.strengths.reduce((sum, value) => sum + value, 0),
      0,
      1e-6,
    );
  }
  assert.throws(() => api.fitDavidson(4, [], { penalty: 0 }));
});

test("balanced fixture counts give zero ex-post correction even with unequal abilities and home advantage", () => {
  const input = { teams: ["A", "B", "C", "D"], matches: [] };
  let day = 1;
  for (let home = 0; home < 4; home++)
    for (let away = 0; away < 4; away++) {
      if (home === away) continue;
      input.matches.push(
        fixture(
          `2020-08-${String(day++).padStart(2, "0")}`,
          home,
          away,
          home === 0 ? 4 : home === 1 ? 2 : 0,
          away === 0 ? 3 : 1,
        ),
      );
    }
  for (const correction of api.scheduleCorrections(input, 6, 1))
    close(correction, 0, 1e-10);
});

test("correction rewards harder opponents and offsets home/away imbalance in points", () => {
  const model = { strengths: [0, 1, -1], homeAdvantage: 0, logDraw: -0.3 };
  const reference = api.balancedExpectedPoints(model);
  assert.ok(api.fixtureCorrections(model, reference, 0, 1)[0] > 0);
  assert.ok(api.fixtureCorrections(model, reference, 0, 2)[0] < 0);
  const equal = { strengths: [0, 0, 0], homeAdvantage: 0.6, logDraw: 0 };
  const balanced = api.balancedExpectedPoints(equal);
  const corrections = api.fixtureCorrections(equal, balanced, 0, 1);
  assert.ok(corrections[0] < 0);
  assert.ok(corrections[1] > 0);
  close(corrections[0] + corrections[1], 0);
});

test("in-season corrections use earlier dates only; ex-post is deliberately retrospective", () => {
  const original = season(),
    changed = structuredClone(original);
  changed.matches.at(-1)[3] = 40;
  changed.matches.at(-1)[4] = 0;
  const before = api.scheduleCorrections(original, 2, 2),
    after = api.scheduleCorrections(changed, 2, 2);
  before.forEach((value, index) => close(value, after[index]));
  const retrospectiveBefore = api.scheduleCorrections(original, 2, 1),
    retrospectiveAfter = api.scheduleCorrections(changed, 2, 1);
  assert.ok(
    retrospectiveBefore.some(
      (value, index) => Math.abs(value - retrospectiveAfter[index]) > 1e-4,
    ),
  );
  const reversed = season();
  reversed.matches = [
    reversed.matches[1],
    reversed.matches[0],
    reversed.matches[3],
    reversed.matches[2],
    ...reversed.matches.slice(4),
  ];
  const reordered = api.scheduleCorrections(reversed, 3, 2),
    ordered = api.scheduleCorrections(season(), 3, 2);
  ordered.forEach((value, index) => close(value, reordered[index]));
  for (const value of api.scheduleCorrections(season(), 1, 2)) close(value, 0);
});

test("changing team indices or cache request order does not change corrections", () => {
  const input = season(),
    permutation = [2, 0, 3, 1];
  const permuted = {
    teams: permutation.map((index) => input.teams[index]),
    matches: input.matches.map(([date, home, away, hg, ag]) => [
      date,
      permutation.indexOf(home),
      permutation.indexOf(away),
      hg,
      ag,
    ]),
  };
  for (const mode of [1, 2]) {
    const expected = api.scheduleCorrections(input, 3, mode),
      actual = api.scheduleCorrections(permuted, 3, mode);
    permutation.forEach((index, newIndex) =>
      close(actual[newIndex], expected[index]),
    );
    const cached = api.scheduleCorrections(input, 2, mode),
      fresh = api.scheduleCorrections(season(), 2, mode);
    cached.forEach((value, index) => close(value, fresh[index]));
  }
});

test("target correction does not change with the historical cohort and is additive for manual P", () => {
  const page = loadPage("analysis.html");
  for (const mode of [1, 2]) {
    page.context.mode = mode;
    page.element("era").value = "2004";
    const first = page.run('calculateComparison(1,10,2026,mode,"")');
    page.element("era").value = "1994";
    const second = page.run('calculateComparison(1,10,2026,mode,"0")');
    close(first.targetCorrection, second.targetCorrection);
    close(second.benchmark, second.targetCorrection);
    close(first.observedPoints, second.observedPoints);
    for (const club of second.seasons)
      close(club.p, club.raw + club.correction);
  }
});

test("both methods produce finite corrections across every embedded season", () => {
  const page = loadPage("analysis.html");
  const result = page.run(`DATA.seasons.map(season => {
    const matches=Math.min(...gameCounts(season));
    const retrospective=adjustedTable(season,matches,1);
    const preMatch=adjustedTable(season,matches,2);
    return {year:season.y,finite:[...retrospective,...preMatch].every(club=>Number.isFinite(club.correction)),
      balanced:season.matches.length===season.teams.length*(season.teams.length-1),
      maxCorrection:Math.max(...retrospective.map(club=>Math.abs(club.correction)))};
  })`);
  for (const season of result) {
    assert.equal(season.finite, true, `Nonfinite correction in ${season.year}`);
    if (season.balanced) close(season.maxCorrection, 0);
  }
});
