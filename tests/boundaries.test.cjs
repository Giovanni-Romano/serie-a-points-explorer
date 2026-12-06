// Tests for the historical boundaries statistical engine (Milestone 1).
// Synthetic fixtures with manually verifiable expected results, plus an
// independent direct recomputation over the embedded archive and a parity
// check between the engine's standings and buildTable in src/common.js.
// Run: node --test tests/boundaries.test.cjs

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.join(root, "src/boundaries-math.js"), "utf8"),
  context,
);
const engine = vm.runInContext(
  `({
    OBJECTIVE_THRESHOLDS,
    matchPoints,
    isCompleteRoundRobin,
    isEligibleSeason,
    isEligibleReferenceSeason,
    eligibleFocusSeasons,
    seasonTrajectories,
    finalStandings,
    objectiveThreshold,
    seasonObservations,
    buildReferenceSample,
    computeBoundaries,
    classifyPoints,
    rollingWindowStart,
    focusTrajectory,
    historicalBoundaries,
  })`,
  context,
);

// Engine objects live in the vm realm; strip realm prototypes for deep
// comparisons against values built in this file.
const plain = (value) => JSON.parse(JSON.stringify(value));

// Synthetic fixtures -------------------------------------------------------

// Complete double round-robin with unique ascending dates.
// scoreOf(home, away) returns [homeGoals, awayGoals].
function doubleRoundRobin(year, teams, scoreOf) {
  const matches = [];
  let index = 0;
  for (let home = 0; home < teams.length; home++) {
    for (let away = 0; away < teams.length; away++) {
      if (home === away) continue;
      const [homeGoals, awayGoals] = scoreOf(teams[home], teams[away]);
      matches.push([dateFor(index++), home, away, homeGoals, awayGoals]);
    }
  }
  return { y: year, teams, matches };
}

function dateFor(index) {
  const day = (index % 27) + 1;
  const month = 8 + Math.floor(index / 27);
  return `2004-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Deterministic strength-based results: the stronger name (higher number)
// always wins 2-0, so final ranks follow the team numbering exactly.
function strengthScoreOf() {
  return (home, away) => {
    const homeStrength = Number(home.slice(1));
    const awayStrength = Number(away.slice(1));
    return homeStrength > awayStrength ? [2, 0] : [0, 2];
  };
}

const ALL_HOME_WINS = () => [1, 0];
const TWENTY_TEAMS = Array.from({ length: 20 }, (_, index) =>
  `T${String(index + 1).padStart(2, "0")}`,
);

// Direct observation builder for boundary-level fixtures. perMatchPoints are
// per-match values; the cumulative trajectory is derived exactly as the
// engine derives it from match results.
function observation(year, team, perMatchPoints, success) {
  const trajectory = [];
  let total = 0;
  for (const value of perMatchPoints) trajectory.push((total += value));
  return {
    year,
    team,
    played: perMatchPoints.length,
    trajectory,
    finalRank: null,
    success,
  };
}

// Boundary calculations on synthetic observations ---------------------------

test("spec example: successes 10/15/20 and failures 4/8/13 give L=9 and U=14", () => {
  const observations = [
    observation(2010, "S1", [3, 1, 1, 1, 1, 3, 0, 0, 0, 0], true), // P(10)=10
    observation(2011, "S2", [3, 3, 3, 3, 3, 0, 0, 0, 0, 0], true), // P(10)=15
    observation(2012, "S3", [3, 3, 3, 3, 3, 3, 1, 1, 0, 0], true), // P(10)=20
    observation(2013, "F1", [1, 1, 1, 1, 0, 0, 0, 0, 0, 0], false), // P(10)=4
    observation(2014, "F2", [3, 1, 3, 1, 0, 0, 0, 0, 0, 0], false), // P(10)=8
    observation(2015, "F3", [3, 3, 3, 1, 3, 0, 0, 0, 0, 0], false), // P(10)=13
  ];
  const boundaries = engine.computeBoundaries(observations);
  assert.equal(boundaries.maxPlayed, 10);
  assert.equal(boundaries.sampleSize, 6);
  assert.equal(boundaries.seasonCount, 6);
  assert.equal(boundaries.rows.length, 10);
  const row = boundaries.rows[9];
  assert.equal(row.m, 10);
  assert.equal(row.eligible, 6);
  assert.equal(row.successes, 3);
  assert.equal(row.failures, 3);
  assert.deepEqual(plain(row.lower), {
    value: 9,
    raw: 10,
    determinants: [{ team: "S1", year: 2010, points: 10 }],
    unattainable: false,
  });
  assert.deepEqual(plain(row.upper), {
    value: 14,
    raw: 13,
    determinants: [{ team: "F3", year: 2015, points: 13 }],
    unattainable: false,
  });
  // Equality with a boundary belongs to that boundary's region.
  assert.equal(engine.classifyPoints(9, row), "below-lower");
  assert.equal(engine.classifyPoints(14, row), "above-upper");
  assert.equal(engine.classifyPoints(12, row), "between");
  assert.equal(engine.classifyPoints(10, row), "between");
});

test("ties at historical extremes are fully preserved", () => {
  const observations = [
    observation(2010, "A", [3, 1, 1, 1, 1, 3, 0, 0, 0, 0], true), // P(10)=10
    observation(2011, "B", [1, 3, 3, 1, 1, 1, 0, 0, 0, 0], true), // P(10)=10
    observation(2012, "C", [3, 3, 3, 3, 3, 0, 0, 0, 0, 0], true), // P(10)=15
    observation(2013, "D", [3, 3, 3, 1, 3, 0, 0, 0, 0, 0], false), // P(10)=13
    observation(2014, "E", [1, 3, 3, 1, 3, 1, 1, 0, 0, 0], false), // P(10)=13
  ];
  const row = engine.computeBoundaries(observations).rows[9];
  assert.deepEqual(
    plain(row.lower.determinants.map((entry) => entry.team)),
    ["A", "B"],
  );
  assert.deepEqual(
    plain(row.upper.determinants.map((entry) => entry.team)),
    ["D", "E"],
  );
  assert.equal(row.lower.value, 9);
  assert.equal(row.upper.value, 14);
});

test("determining observations may change between match counts", () => {
  const observations = [
    observation(2010, "Early", [3, 0, 0, 0, 4], true), // P(1)=3, P(5)=7
    observation(2011, "Late", [0, 0, 0, 9, 0], true), // P(1)=0, P(5)=9
  ];
  const rows = engine.computeBoundaries(observations).rows;
  assert.equal(rows[0].lower.raw, 0);
  assert.equal(rows[0].lower.determinants[0].team, "Late");
  assert.equal(rows[4].lower.raw, 7);
  assert.equal(rows[4].lower.determinants[0].team, "Early");
});

test("empty success or failure groups give undefined boundaries, never zero", () => {
  const noSuccesses = [
    observation(2010, "Win", [3, 3, 3, 3, 3], true), // played 5, then no data
    observation(2011, "F1", [1, 1, 1, 1, 0, 0, 0, 0, 0, 0], false),
    observation(2012, "F2", [3, 1, 3, 1, 0, 0, 0, 0, 0, 0], false),
  ];
  const rows = engine.computeBoundaries(noSuccesses).rows;
  assert.equal(rows.length, 10);
  for (const [index, row] of rows.entries()) {
    if (index < 5) {
      assert.notEqual(row.lower, null);
    } else {
      assert.equal(row.lower, null); // undefined, not 0
      assert.equal(row.successes, 0);
    }
    assert.notEqual(row.upper, null);
  }
  const noFailures = [
    observation(2010, "S1", [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], true),
    observation(2011, "S2", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], true),
    observation(2012, "Lost", [0, 0, 0, 0, 0], false), // played 5
  ];
  const upperRows = engine.computeBoundaries(noFailures).rows;
  for (const [index, row] of upperRows.entries()) {
    assert.notEqual(row.lower, null);
    if (index < 5) assert.notEqual(row.upper, null);
    else {
      assert.equal(row.upper, null);
      assert.equal(row.failures, 0);
    }
  }
});

test("lower boundary of -1 is valid and flagged as unattainable", () => {
  const observations = [
    observation(2010, "Zero", [0, 0, 0, 3, 3], true), // P(3)=0
    observation(2011, "One", [1, 0, 0, 0, 0], false), // P(3)=1
  ];
  const row = engine.computeBoundaries(observations).rows[2];
  assert.equal(row.lower.value, -1);
  assert.equal(row.lower.raw, 0);
  assert.equal(row.lower.unattainable, true);
  assert.equal(row.upper.value, 2);
  // No attainable points total lies at or below -1, so nothing is classified
  // below the lower boundary here.
  assert.equal(engine.classifyPoints(0, row), "between");
  assert.equal(engine.classifyPoints(2, row), "above-upper");
});

test("upper boundary beyond the attainable range is valid and flagged", () => {
  const observations = [
    observation(2010, "Perfect", [3, 3], true),
    observation(2011, "Winless", [0, 0], false), // P(2)=0, maximum failed total
  ];
  const row = engine.computeBoundaries(observations).rows[1];
  assert.equal(row.upper.value, 1);
  assert.equal(row.upper.unattainable, false);
  const perfectFailures = [
    observation(2010, "S1", [3, 3, 0], true),
    observation(2011, "F1", [3, 3], false), // failed with the maximum P(2)=6
  ];
  const beyond = engine.computeBoundaries(perfectFailures).rows[1];
  assert.equal(beyond.upper.value, 7);
  assert.equal(beyond.upper.raw, 6);
  assert.equal(beyond.upper.unattainable, true); // 7 > 3m = 6
  assert.equal(engine.classifyPoints(6, beyond), "between");
  assert.equal(engine.classifyPoints(7, beyond), "above-upper");
});

test("overlapping boundary conditions are classified as a historical gap", () => {
  // Gap case: L(10) = 15 - 1 = 14 and U(10) = 13 + 1 = 14, so the total 14
  // satisfies both boundary conditions.
  const touching = [
    observation(2010, "S1", [3, 3, 3, 3, 3, 0, 0, 0, 0, 0], true), // P=15
    observation(2011, "F1", [3, 3, 3, 1, 3, 0, 0, 0, 0, 0], false), // P=13
  ];
  const touchingRow = engine.computeBoundaries(touching).rows[9];
  assert.equal(touchingRow.lower.value, 14);
  assert.equal(touchingRow.upper.value, 14);
  assert.equal(engine.classifyPoints(14, touchingRow), "gap");
  assert.equal(engine.classifyPoints(13, touchingRow), "below-lower");
  assert.equal(engine.classifyPoints(15, touchingRow), "above-upper");
  // Overlapping case: L(10) = 19 strictly above U(10) = 14.
  const overlapping = [
    observation(2010, "S1", [3, 3, 3, 3, 3, 3, 1, 1, 0, 0], true), // P=20
    observation(2011, "F1", [3, 3, 3, 1, 3, 0, 0, 0, 0, 0], false), // P=13
  ];
  const overlapRow = engine.computeBoundaries(overlapping).rows[9];
  assert.equal(overlapRow.lower.value, 19);
  assert.equal(overlapRow.upper.value, 14);
  for (const points of [14, 15, 16, 19])
    assert.equal(engine.classifyPoints(points, overlapRow), "gap");
  assert.equal(engine.classifyPoints(13, overlapRow), "below-lower");
  assert.equal(engine.classifyPoints(20, overlapRow), "above-upper");
  assert.equal(engine.classifyPoints(6, overlapRow), "below-lower");
});

test("objective thresholds map custom k to the predefined objectives", () => {
  assert.equal(engine.OBJECTIVE_THRESHOLDS.championship, 1);
  assert.equal(engine.OBJECTIVE_THRESHOLDS["top-4"], 4);
  assert.equal(engine.OBJECTIVE_THRESHOLDS["top-5"], 5);
  assert.equal(engine.OBJECTIVE_THRESHOLDS["top-6"], 6);
  assert.equal(engine.OBJECTIVE_THRESHOLDS["avoid-relegation"], 17);
  for (const [objective, k] of [
    ["championship", 1],
    ["top-4", 4],
    ["top-5", 5],
    ["top-6", 6],
    ["avoid-relegation", 17],
  ]) {
    assert.equal(
      engine.objectiveThreshold("custom", k),
      engine.objectiveThreshold(objective),
    );
  }
  assert.throws(() => engine.objectiveThreshold("custom", null));
  assert.throws(() => engine.objectiveThreshold("custom", 0));
  assert.throws(() => engine.objectiveThreshold("unknown"));
});

// Reference-sample construction --------------------------------------------

function syntheticArchive() {
  const seasons = [];
  for (const year of [2004, 2006, 2009, 2010, 2014])
    seasons.push(doubleRoundRobin(year, TWENTY_TEAMS, ALL_HOME_WINS));
  // Two-point era: 20 clubs but not eligible.
  seasons.push(doubleRoundRobin(1990, TWENTY_TEAMS, ALL_HOME_WINS));
  // Wrong league size: 18 clubs in the three-point era.
  seasons.push(doubleRoundRobin(2010, TWENTY_TEAMS.slice(0, 18), ALL_HOME_WINS));
  // Incomplete season: one match missing.
  const incomplete = doubleRoundRobin(2008, TWENTY_TEAMS, ALL_HOME_WINS);
  incomplete.matches.pop();
  seasons.push(incomplete);
  return seasons;
}

test("reference sample keeps only eligible completed seasons before the focus season", () => {
  const seasons = syntheticArchive();
  const sample = engine.buildReferenceSample(seasons, 2012, "championship");
  assert.deepEqual(
    [...new Set(sample.map((entry) => entry.year))].sort((a, b) => a - b),
    [2004, 2006, 2009, 2010],
  );
  assert.equal(sample.length, 80); // 4 seasons x 20 clubs
  assert.equal(engine.isEligibleSeason(seasons[5]), false); // 1990: 2-point era
  assert.equal(engine.isEligibleSeason(seasons[6]), false); // 18 clubs
  assert.equal(engine.isEligibleReferenceSeason(seasons[7]), false); // incomplete
});

test("historical-period filtering applies eraStart to the reference sample", () => {
  const seasons = syntheticArchive();
  for (const [eraStart, expected] of [
    [0, [2004, 2006, 2009, 2010]],
    [2006, [2006, 2009, 2010]],
    [2007, [2009, 2010]],
    [2010, [2010]],
    [2011, []],
  ]) {
    const sample = engine.buildReferenceSample(
      seasons,
      2012,
      "championship",
      null,
      eraStart,
    );
    assert.deepEqual(
      [...new Set(sample.map((entry) => entry.year))].sort((a, b) => a - b),
      expected,
    );
  }
});

test("the focus season and later seasons never enter the reference sample", () => {
  const seasons = syntheticArchive();
  const sample = engine.buildReferenceSample(seasons, 2010, "championship");
  const years = [...new Set(sample.map((entry) => entry.year))];
  assert.deepEqual(years.sort((a, b) => a - b), [2004, 2006, 2009]);
  // The focus season itself, even when eligible and complete, is excluded.
  assert.equal(years.includes(2010), false);
});

test("the earliest eligible focus season has an empty reference sample", () => {
  const seasons = syntheticArchive();
  const result = engine.historicalBoundaries(seasons, 2004, "championship");
  assert.equal(result.sample.length, 0);
  assert.equal(result.boundaries.sampleSize, 0);
  assert.equal(result.boundaries.seasonCount, 0);
  assert.equal(result.boundaries.rows.length, 0);
});

test("eligible focus seasons include the incomplete current season", () => {
  const seasons = syntheticArchive();
  const years = engine.eligibleFocusSeasons(seasons).map((season) => season.y);
  assert.deepEqual(
    years.sort((a, b) => a - b),
    [2004, 2006, 2008, 2009, 2010, 2014],
  );
});

test("custom top-k reproduces every predefined objective and k=N has no upper boundary", () => {
  const seasons = [doubleRoundRobin(2010, TWENTY_TEAMS, strengthScoreOf())];
  const equivalent = [
    ["championship", 1],
    ["top-4", 4],
    ["top-5", 5],
    ["top-6", 6],
    ["avoid-relegation", 17],
  ];
  for (const [objective, k] of equivalent) {
    const predefined = engine.historicalBoundaries(seasons, 2011, objective);
    const custom = engine.historicalBoundaries(seasons, 2011, "custom", k);
    assert.deepEqual(custom.boundaries, predefined.boundaries);
    assert.equal(predefined.boundaries.sampleSize, 20);
    assert.equal(predefined.boundaries.rows.length, 38);
  }
  // k = 1: exactly one success (the reconstructed champion) at every m.
  const champion = engine.historicalBoundaries(seasons, 2011, "championship");
  const topRow = champion.boundaries.rows[37];
  assert.equal(topRow.successes, 1);
  assert.equal(topRow.failures, 19);
  // k = 17: exactly three failures at every completed m.
  const relegation = engine.historicalBoundaries(
    seasons,
    2011,
    "avoid-relegation",
  );
  assert.equal(relegation.boundaries.rows[37].failures, 3);
  // k = N = 20: every observation succeeds, so the lower boundary is defined
  // and the upper boundary is undefined for every m.
  const everyone = engine.historicalBoundaries(seasons, 2011, "custom", 20);
  for (const row of everyone.boundaries.rows) {
    assert.equal(row.successes, 20);
    assert.equal(row.failures, 0);
    assert.notEqual(row.lower, null);
    assert.equal(row.upper, null);
  }
  assert.equal(everyone.boundaries.rows[0].lower.value, -1);
  assert.equal(everyone.boundaries.rows[0].lower.unattainable, true);
});

// Real-data verification ----------------------------------------------------

// Loads the authoritative embedded dataset from analysis.html.
function loadArchive() {
  const html = fs.readFileSync(path.join(root, "analysis.html"), "utf8");
  const match = html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  return JSON.parse(match[1]).seasons;
}

// Independent recomputation that does not reuse the engine: its own cumulative
// points loop and its own copy of the Observatory ranking convention.
function directSeasonObservations(season, threshold) {
  const clubCount = season.teams.length;
  const points = new Array(clubCount).fill(0);
  const goalsFor = new Array(clubCount).fill(0);
  const goalsAgainst = new Array(clubCount).fill(0);
  const cumulative = Array.from({ length: clubCount }, () => []);
  for (const [, home, away, homeGoals, awayGoals] of season.matches) {
    const homePoints =
      homeGoals > awayGoals ? 3 : homeGoals === awayGoals ? 1 : 0;
    const awayPoints =
      awayGoals > homeGoals ? 3 : homeGoals === awayGoals ? 1 : 0;
    points[home] += homePoints;
    points[away] += awayPoints;
    goalsFor[home] += homeGoals;
    goalsAgainst[home] += awayGoals;
    goalsFor[away] += awayGoals;
    goalsAgainst[away] += homeGoals;
    cumulative[home].push(points[home]);
    cumulative[away].push(points[away]);
  }
  const order = season.teams
    .map((name, index) => index)
    .sort(
      (a, b) =>
        points[b] - points[a] ||
        goalsFor[b] - goalsAgainst[b] - (goalsFor[a] - goalsAgainst[a]) ||
        goalsFor[b] - goalsFor[a] ||
        season.teams[a].localeCompare(season.teams[b]),
    );
  const rank = new Array(clubCount);
  order.forEach((clubIndex, position) => {
    rank[clubIndex] = position + 1;
  });
  return season.teams.map((team, index) => ({
    year: season.y,
    team,
    played: cumulative[index].length,
    trajectory: cumulative[index],
    finalRank: rank[index],
    success: rank[index] <= threshold,
  }));
}

function directSample(seasons, focusYear, threshold) {
  const sample = [];
  for (const season of seasons) {
    if (season.y >= focusYear || season.y < 1994 || season.teams.length !== 20)
      continue;
    if (season.matches.length !== 380) continue;
    sample.push(...directSeasonObservations(season, threshold));
  }
  return sample;
}

function directBoundaryRow(sample, m) {
  const eligible = sample.filter((entry) => entry.played >= m);
  const successPoints = eligible
    .filter((entry) => entry.success)
    .map((entry) => entry.trajectory[m - 1]);
  const failurePoints = eligible
    .filter((entry) => !entry.success)
    .map((entry) => entry.trajectory[m - 1]);
  return {
    m,
    eligible: eligible.length,
    successes: successPoints.length,
    failures: failurePoints.length,
    lower: successPoints.length
      ? {
          value: Math.min(...successPoints) - 1,
          raw: Math.min(...successPoints),
        }
      : null,
    upper: failurePoints.length
      ? {
          value: Math.max(...failurePoints) + 1,
          raw: Math.max(...failurePoints),
        }
      : null,
  };
}

function assertRowsAgree(engineBoundaries, sample, label) {
  for (const [index, row] of engineBoundaries.rows.entries()) {
    const direct = directBoundaryRow(sample, index + 1);
    assert.equal(row.eligible, direct.eligible, `${label} eligible @${row.m}`);
    assert.equal(
      row.successes,
      direct.successes,
      `${label} successes @${row.m}`,
    );
    assert.equal(row.failures, direct.failures, `${label} failures @${row.m}`);
    assert.equal(
      row.lower?.value ?? null,
      direct.lower?.value ?? null,
      `${label} L @${row.m}`,
    );
    assert.equal(
      row.lower?.raw ?? null,
      direct.lower?.raw ?? null,
      `${label} L raw @${row.m}`,
    );
    assert.equal(
      row.upper?.value ?? null,
      direct.upper?.value ?? null,
      `${label} U @${row.m}`,
    );
    assert.equal(
      row.upper?.raw ?? null,
      direct.upper?.raw ?? null,
      `${label} U raw @${row.m}`,
    );
  }
}

const ARCHIVE = loadArchive();

test("real archive: eligibility selects exactly the 2004-05 onward seasons", () => {
  const years = engine.eligibleFocusSeasons(ARCHIVE).map((season) => season.y);
  assert.deepEqual(
    years,
    Array.from({ length: 23 }, (_, index) => 2004 + index),
  );
  // The 20-club two-point seasons 1948-1952 are not eligible.
  for (const season of ARCHIVE) {
    if (season.y < 2004) assert.equal(engine.isEligibleSeason(season), false);
  }
});

test("real archive: engine boundaries match an independent recomputation", () => {
  const cases = [
    [2026, "avoid-relegation", null],
    [2026, "championship", null],
    [2026, "top-6", null],
    [2015, "custom", 5],
    [2015, "avoid-relegation", null],
    [2011, "custom", 17],
  ];
  for (const [focusYear, objective, customK] of cases) {
    const threshold = engine.objectiveThreshold(objective, customK);
    const { sample, boundaries } = engine.historicalBoundaries(
      ARCHIVE,
      focusYear,
      objective,
      customK,
    );
    const direct = directSample(ARCHIVE, focusYear, threshold);
    assert.deepEqual(plain(sample), plain(direct));
    assert.equal(boundaries.sampleSize, direct.length);
    assert.equal(
      boundaries.seasonCount,
      new Set(direct.map((entry) => entry.year)).size,
    );
    assertRowsAgree(boundaries, direct, `${objective} focus ${focusYear}`);
  }
});

test("real archive: 2026 focus sample shape and boundary sanity", () => {
  const { sample, boundaries } = engine.historicalBoundaries(
    ARCHIVE,
    2026,
    "avoid-relegation",
  );
  assert.equal(boundaries.seasonCount, 22); // 2004-05 .. 2025-26
  assert.equal(boundaries.sampleSize, 440);
  assert.equal(boundaries.maxPlayed, 38);
  assert.equal(sample.every((entry) => entry.played === 38), true);
  for (const row of boundaries.rows) {
    assert.equal(row.eligible, 440);
    assert.equal(row.successes, 374); // 17 of 20 succeed per season
    assert.equal(row.failures, 66); // 3 of 20 fail per season
    assert.notEqual(row.lower, null);
    assert.notEqual(row.upper, null);
  }
  // With every reference season complete, eligible totals can only grow with
  // m, so the empirical lower boundary is non-decreasing here (verified on the
  // data, not assumed by the engine).
  for (const [index, row] of boundaries.rows.slice(1).entries()) {
    assert.equal(
      row.lower.value >= boundaries.rows[index].lower.value,
      true,
      `L non-decreasing at m=${row.m}`,
    );
  }
});

test("real archive: finalStandings matches buildTable ordering exactly", () => {
  const commonContext = vm.createContext({
    document: { getElementById: () => null },
  });
  vm.runInContext(
    fs.readFileSync(path.join(root, "src/common.js"), "utf8"),
    commonContext,
  );
  const buildTable = vm.runInContext("buildTable", commonContext);
  let compared = 0;
  for (const season of ARCHIVE) {
    if (!engine.isEligibleReferenceSeason(season)) continue;
    const reference = buildTable(season, 38);
    const engineTable = engine.finalStandings(season);
    assert.deepEqual(
      engineTable.map((club) => [club.name, club.p]),
      reference.map((club) => [club.name, club.p]),
    );
    compared++;
  }
  assert.equal(compared, 22);
});

test("real archive: focus trajectories match truncated buildTable points", () => {
  const commonContext = vm.createContext({
    document: { getElementById: () => null },
  });
  vm.runInContext(
    fs.readFileSync(path.join(root, "src/common.js"), "utf8"),
    commonContext,
  );
  const buildTable = vm.runInContext("buildTable", commonContext);
  const current = ARCHIVE.find((season) => season.y === 2026);
  const minimum = Math.min(
    ...engine.seasonTrajectories(current).map((entry) => entry.played),
  );
  const truncated = buildTable(current, minimum);
  for (const club of truncated) {
    const trajectory = engine.focusTrajectory(current, club.name);
    assert.equal(trajectory.played >= minimum, true);
    assert.equal(trajectory.points[minimum - 1], club.p);
  }
});

test("performance: full-archive boundaries well under interactive budgets", () => {
  const start = process.hrtime.bigint();
  for (const objective of [
    "championship",
    "top-4",
    "top-5",
    "top-6",
    "avoid-relegation",
    "custom",
  ]) {
    const result = engine.historicalBoundaries(
      ARCHIVE,
      2026,
      objective,
      objective === "custom" ? 10 : null,
    );
    assert.equal(result.boundaries.rows.length, 38);
  }
  const milliseconds = Number(process.hrtime.bigint() - start) / 1e6;
  console.log(
    `six full-archive boundary computations: ${milliseconds.toFixed(1)} ms`,
  );
  assert.equal(milliseconds < 2000, true);
});

test("classification distinguishes undefined-boundary situations", () => {
  // Both defined: below / above / between / gap (covered above); here only the
  // states arising from undefined boundaries.
  const noSuccesses = [
    observation(2010, "Win", [3, 3, 3, 3, 3], true), // played 5
    observation(2011, "F1", [1, 1, 1, 1, 0, 0, 0, 0, 0, 0], false),
    observation(2012, "F2", [3, 1, 3, 1, 0, 0, 0, 0, 0, 0], false),
  ];
  const upperRows = engine.computeBoundaries(noSuccesses).rows;
  // At m = 8 only the upper boundary is defined (no historical successes).
  assert.equal(upperRows[7].lower, null);
  assert.notEqual(upperRows[7].upper, null);
  assert.equal(engine.classifyPoints(3, upperRows[7]), "upper-only");
  assert.equal(engine.classifyPoints(9, upperRows[7]), "above-upper");
  const noFailures = [
    observation(2010, "S1", [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], true),
    observation(2011, "S2", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], true),
    observation(2012, "Lost", [0, 0, 0, 0, 0], false), // played 5
  ];
  const lowerRows = engine.computeBoundaries(noFailures).rows;
  // At m = 8 only the lower boundary is defined (no historical failures),
  // as with a custom top-N objective.
  assert.notEqual(lowerRows[7].lower, null);
  assert.equal(lowerRows[7].upper, null);
  assert.equal(engine.classifyPoints(3, lowerRows[7]), "below-lower");
  assert.equal(engine.classifyPoints(20, lowerRows[7]), "lower-only");
  // Both undefined: no classification between non-existent boundaries.
  assert.equal(
    engine.classifyPoints(5, { lower: null, upper: null }),
    "no-boundaries",
  );
  // Both defined and neither condition applies: "between" only here.
  const bothDefined = engine.computeBoundaries([
    observation(2010, "S1", [3, 3, 3, 3, 3, 0, 0, 0, 0, 0], true), // P(10)=15
    observation(2011, "F1", [3, 3, 3, 1, 3, 0, 0, 0, 0, 0], false), // P(10)=13
  ]).rows[9];
  assert.equal(engine.classifyPoints(14, bothDefined), "gap");
  assert.equal(engine.classifyPoints(15, bothDefined), "above-upper");
  const spread = engine.computeBoundaries([
    observation(2010, "S1", [3, 3, 3, 3, 3, 0, 0, 0, 0, 0], true), // P=15
    observation(2011, "F1", [3, 3, 3, 3, 3, 3, 0, 0, 0, 0], false), // P=18
  ]).rows[9];
  assert.equal(spread.lower.value, 14);
  assert.equal(spread.upper.value, 19);
  assert.equal(engine.classifyPoints(16, spread), "between");
  assert.equal(engine.classifyPoints(13, spread), "below-lower");
  assert.equal(engine.classifyPoints(20, spread), "above-upper");
});

test("rolling historical windows are relative to the focus season", () => {
  assert.equal(engine.rollingWindowStart(2026, 0), 0);
  assert.equal(engine.rollingWindowStart(2026, 10), 2016);
  assert.throws(() => engine.rollingWindowStart(2026, -1));
  assert.throws(() => engine.rollingWindowStart(2026, 2.5));
  const seasons = syntheticArchive();
  // Focus 2012, previous 3 seasons: starting years 2009..2011; the incomplete
  // 2008 season is outside the window and 2011 is missing entirely.
  const sample = engine.buildReferenceSample(
    seasons,
    2012,
    "championship",
    null,
    engine.rollingWindowStart(2012, 3),
  );
  assert.deepEqual(
    [...new Set(sample.map((entry) => entry.year))].sort((a, b) => a - b),
    [2009, 2010],
  );
  // A window extending beyond the earliest eligible season is intersected with
  // the available seasons, never extended backwards to compensate.
  const clipped = engine.buildReferenceSample(
    seasons,
    2006,
    "championship",
    null,
    engine.rollingWindowStart(2006, 5),
  );
  assert.deepEqual(
    [...new Set(clipped.map((entry) => entry.year))].sort((a, b) => a - b),
    [2004],
  );
  // Real archive: focus 2026, previous 10 seasons = 2016-17 .. 2025-26.
  const recent = engine.historicalBoundaries(
    ARCHIVE,
    2026,
    "avoid-relegation",
    null,
    engine.rollingWindowStart(2026, 10),
  );
  const years = [...new Set(recent.sample.map((entry) => entry.year))].sort(
    (a, b) => a - b,
  );
  assert.deepEqual(years, Array.from({ length: 10 }, (_, i) => 2016 + i));
  assert.equal(recent.boundaries.seasonCount, 10);
  // Previous 20 seasons reach 2006-07; all 20 are present in the archive.
  const twenty = engine.historicalBoundaries(
    ARCHIVE,
    2026,
    "avoid-relegation",
    null,
    engine.rollingWindowStart(2026, 20),
  );
  assert.equal(twenty.boundaries.seasonCount, 20);
});

test("completeness also rejects fixture lists that violate the pairwise home-and-away structure", () => {
  const valid = doubleRoundRobin(2010, TWENTY_TEAMS, strengthScoreOf());
  assert.equal(engine.isCompleteRoundRobin(valid), true);
  // Move the reverse fixture of the pair (T01, T02) to T01's ground: the total
  // number of matches and every club's match count stay intact, but T01 hosts
  // T02 twice and never visits T02.
  const unbalanced = doubleRoundRobin(2010, TWENTY_TEAMS, strengthScoreOf());
  const reverse = unbalanced.matches.find(
    ([, home, away]) => home === 1 && away === 0,
  );
  reverse[1] = 0;
  reverse[2] = 1;
  // The pre-strengthening conditions still hold on the corrupted fixture list,
  // so this fixture targets exactly the pairwise condition.
  assert.equal(unbalanced.matches.length, 20 * 19);
  const counts = new Array(20).fill(0);
  for (const [, home, away] of unbalanced.matches) {
    counts[home]++;
    counts[away]++;
  }
  assert.deepEqual(counts, new Array(20).fill(38));
  assert.equal(engine.isCompleteRoundRobin(unbalanced), false);
  // Every currently eligible completed archive season passes the strengthened
  // check, so reference samples and boundary results are unchanged.
  let referenceSeasons = 0;
  for (const season of ARCHIVE)
    if (engine.isEligibleReferenceSeason(season)) referenceSeasons++;
  assert.equal(referenceSeasons, 22);
  const { boundaries } = engine.historicalBoundaries(
    ARCHIVE,
    2026,
    "avoid-relegation",
  );
  assert.equal(boundaries.sampleSize, 440);
  assert.equal(boundaries.rows[37].lower.value, 30);
  assert.equal(boundaries.rows[37].upper.value, 43);
});
