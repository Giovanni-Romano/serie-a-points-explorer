// Functional tests for the historical boundaries page (Milestone 2).
// Uses the shared simulated-DOM page loader and the statistical engine's
// documented behaviour. Run: node --test tests/boundaries-page.test.cjs

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPage } = require("./helpers.cjs");
const plain = (value) => JSON.parse(JSON.stringify(value));

function select(page, id, value) {
  page.element(id).value = value;
}

// The simulated DOM does not apply the checked attribute, so mirror the
// default on state of the two boundary toggles explicitly.
function enableToggles(page) {
  page.element("show-lower").checked = true;
  page.element("show-upper").checked = true;
}

function choose(page, team, objective, k) {
  select(page, "team", team);
  select(page, "objective", objective);
  if (k !== undefined) select(page, "k", String(k));
  page.run("draw()");
}

test("boundaries page: informative empty state before any selection", () => {
  const page = loadPage("boundaries.html");
  assert.equal(page.element("boundaries-empty").hidden, false);
  assert.match(page.element("boundaries-empty").textContent, /Select a team/);
  assert.equal(page.element("chart").innerHTML, "");
  assert.equal(page.element("export").disabled, true);
  assert.equal(page.element("summary-rows").innerHTML, "");
  assert.equal(page.element("custom-k-label").hidden, true);
  // The focus-season selector contains only eligible seasons.
  const seasonOptions = page.run(
    "[...document.getElementById('season').innerHTML.matchAll(/value=\\\"(\\d+)\\\"/g)].map(m=>Number(m[1]))",
  );
  assert.deepEqual(
    plain(seasonOptions),
    Array.from({ length: 23 }, (_, index) => 2026 - index),
  );
});

test("boundaries page: selection renders boundaries consistent with the engine", () => {
  const page = loadPage("boundaries.html");
  enableToggles(page);
  choose(page, "Inter", "avoid-relegation");
  const model = page.run("lastBoundaries");
  assert.equal(model.inputs.year, 2026);
  assert.equal(model.result.boundaries.seasonCount, 22);
  assert.equal(model.result.boundaries.sampleSize, 440);
  const played = model.result.trajectory.played;
  const summary = page.run("lastSummary");
  assert.equal(summary.matches, played);
  assert.equal(
    summary.points,
    model.result.trajectory.points[played - 1],
  );
  assert.equal(
    summary.lower,
    model.result.boundaries.rows[played - 1].lower.value,
  );
  assert.equal(
    summary.upper,
    model.result.boundaries.rows[played - 1].upper.value,
  );
  assert.equal(summary.seasons, 22);
  assert.equal(summary.observations, 440);
  const chart = page.element("chart").innerHTML;
  assert.match(chart, /class="boundary-line lower"/);
  assert.match(chart, /class="boundary-line upper"/);
  assert.match(chart, /class="focus-line"/);
  assert.match(
    chart,
    new RegExp(`data-m="${played}" data-value="${summary.points}"`),
  );
  // The lowest displayed tick is 0; negative boundaries are clipped.
  assert.match(chart, />0<\/text>/);
  assert.doesNotMatch(chart, />-2</);
  assert.doesNotMatch(chart, /data-m="1" data-side="lower"/);
  // Nice, evenly spaced ticks (maxPoints 47 -> step 10, domain 50).
  for (const tick of ["0", "10", "20", "30", "40", "50"])
    assert.match(chart, new RegExp(`>${tick}</text>`));
  // The known real-data extreme: L(38) = 30 for avoid relegation.
  assert.match(chart, /data-m="38" data-side="lower" data-value="30"/);
  assert.match(
    page.element("status").textContent,
    /22 eligible seasons \(2004–05 – 2025–26\)/,
  );
  assert.equal(page.element("export").disabled, false);
});

test("boundaries page: custom top-k waits for k and matches predefined objectives", () => {
  const page = loadPage("boundaries.html");
  choose(page, "Inter", "avoid-relegation");
  const predefined = plain(page.run("lastBoundaries.result.boundaries"));
  select(page, "objective", "custom");
  page.run("draw()");
  assert.equal(page.element("custom-k-label").hidden, false);
  assert.equal(page.run("document.getElementById('boundaries-controls').classList.contains('with-k')"), true);
  // Still an empty state until k is explicitly selected.
  assert.equal(page.element("boundaries-empty").hidden, false);
  assert.equal(page.run("lastBoundaries"), null);
  select(page, "k", "17");
  page.run("draw()");
  assert.equal(page.element("boundaries-empty").hidden, true);
  assert.deepEqual(
    plain(page.run("lastBoundaries.result.boundaries")),
    predefined,
  );
  // k = 1 duplicates the Championship objective.
  select(page, "k", "1");
  page.run("draw()");
  const customTop1 = plain(page.run("lastBoundaries.result.boundaries"));
  select(page, "objective", "championship");
  page.run("draw()");
  assert.deepEqual(
    plain(page.run("lastBoundaries.result.boundaries")),
    customTop1,
  );
});

test("boundaries page: rolling historical windows filter the reference sample", () => {
  const page = loadPage("boundaries.html");
  choose(page, "Inter", "avoid-relegation");
  select(page, "window", "10");
  page.run("draw()");
  let model = page.run("lastBoundaries");
  assert.equal(model.result.boundaries.seasonCount, 10);
  assert.deepEqual(
    [...new Set(model.result.sample.map((entry) => entry.year))].sort(
      (a, b) => a - b,
    ),
    Array.from({ length: 10 }, (_, index) => 2016 + index),
  );
  assert.match(
    page.element("status").textContent,
    /Reference: 10 eligible seasons \(2016–17 – 2025–26\)/,
  );
  select(page, "window", "20");
  page.run("draw()");
  model = page.run("lastBoundaries");
  assert.equal(model.result.boundaries.seasonCount, 20);
  // A window older than the archive is clipped to the available seasons.
  select(page, "season", "2009");
  page.element("season").listeners.change[0]();
  select(page, "team", "Inter");
  select(page, "objective", "avoid-relegation");
  select(page, "window", "20");
  page.run("draw()");
  model = page.run("lastBoundaries");
  assert.equal(model.result.boundaries.seasonCount, 5); // 2004-05 .. 2008-09
});

test("boundaries page: focus-season change preserves or resets the team", () => {
  const page = loadPage("boundaries.html");
  choose(page, "Como", "avoid-relegation");
  assert.equal(page.run("lastBoundaries.inputs.year"), 2026);
  select(page, "season", "2015");
  page.element("season").listeners.change[0]();
  // Como does not play in 2015-16, so the selection resets.
  assert.equal(page.element("team").value, "");
  select(page, "team", "Inter");
  page.run("draw()");
  assert.equal(page.run("lastBoundaries.inputs.year"), 2015);
  assert.equal(page.run("lastBoundaries.result.boundaries.seasonCount"), 11);
  // Sassuolo plays in 2015-16 but not in 2004-05: switching again resets.
  select(page, "team", "Sassuolo");
  page.run("draw()");
  select(page, "season", "2004");
  page.element("season").listeners.change[0]();
  assert.equal(page.element("team").value, "");
  assert.equal(page.element("boundaries-empty").hidden, false);
  choose(page, "Milan", "avoid-relegation");
  // 2004-05 is the earliest eligible season: empty reference sample.
  assert.equal(page.run("lastBoundaries.result.boundaries.sampleSize"), 0);
  assert.equal(page.element("boundaries-empty").hidden, false);
  assert.match(
    page.element("boundaries-empty").textContent,
    /No eligible completed historical season/,
  );
  const chart = page.element("chart").innerHTML;
  assert.match(chart, /class="focus-marker"/);
  assert.doesNotMatch(chart, /class="boundary-line/);
  const summary = page.run("lastSummary");
  assert.equal(summary.seasons, 0);
  assert.equal(summary.lower, null);
  assert.equal(summary.upper, null);
  assert.equal(summary.region, "empty-sample");
});

test("boundaries page: boundary visibility toggles and unattainable boundary markers", () => {
  const page = loadPage("boundaries.html");
  enableToggles(page);
  choose(page, "Inter", "avoid-relegation");
  // The two checkboxes form one grouped container at every width (source-level
  // check: the fake document does not implement querySelector).
  const pageHtml = fs.readFileSync(
    path.join(__dirname, "..", "src", "pages", "boundaries.html"),
    "utf8",
  );
  assert.match(
    pageHtml,
    /<div class="boundary-toggles"><label class="curve-toggle"><input id="show-lower"[\s\S]*?<label class="curve-toggle"><input id="show-upper"[^<]*<span[^<]*<\/span><\/label><\/div>/,
  );
  // The custom top-k selector adds a sixth control track while visible.
  assert.equal(page.run("document.getElementById('boundaries-controls').classList.contains('with-k')"), false);
  let chart = page.element("chart").innerHTML;
  // L(1) = -1 is valid but unattainable: it is clipped from the drawing
  // (never drawn at 0) and remains in the summary data and CSV export.
  assert.doesNotMatch(chart, /data-m="1" data-side="lower"/);
  assert.equal(page.run("lastBoundaries.result.boundaries.rows[0].lower.value"), -1);
  page.element("show-lower").checked = false;
  page.run("draw()");
  chart = page.element("chart").innerHTML;
  assert.doesNotMatch(chart, /class="boundary-line lower"/);
  assert.match(chart, /class="boundary-line upper"/);
  assert.equal(page.element("legend-lower").hidden, true);
  assert.equal(page.element("legend-upper").hidden, false);
  page.element("show-lower").checked = true;
  page.element("show-upper").checked = false;
  page.run("draw()");
  chart = page.element("chart").innerHTML;
  assert.match(chart, /class="boundary-line lower"/);
  assert.doesNotMatch(chart, /class="boundary-line upper"/);
});

test("boundaries page: overlapping and undefined boundary states render correctly", () => {
  const page = loadPage("boundaries.html");
  // Synthetic result with a gap at m = 10: L(10) = U(10) = 14.
  const rows = [];
  for (let m = 1; m <= 10; m++) {
    const gap = m === 10;
    rows.push({
      m,
      eligible: 440,
      successes: 374,
      failures: 66,
      lower: { value: gap ? 15 : 10 + m, raw: gap ? 16 : 11 + m, determinants: [{ team: "A", year: 2010, points: gap ? 16 : 11 + m }] },
      upper: { value: gap ? 14 : 20 + m, raw: gap ? 13 : 19 + m, determinants: [{ team: "B", year: 2011, points: gap ? 13 : 19 + m }] },
    });
  }
  const result = {
    boundaries: { rows, sampleSize: 440, seasonCount: 22, maxPlayed: 10 },
    trajectory: { team: "Test", played: 10, points: [3, 6, 9, 12, 13, 14, 14, 14, 14, 14] },
  };
  page.context.syntheticResult = result;
  page.run('renderSummary({ team: "Test", year: 2026, objective: "avoid-relegation", customK: null }, syntheticResult)');
  const summary = page.run("lastSummary");
  assert.equal(summary.region, "gap");
  assert.match(
    page.element("summary-interpretation").textContent,
    /gap between historical successes and failures/,
  );
  page.run('renderChart({ team: "Test" }, syntheticResult)');
  const chart = page.element("chart").innerHTML;
  assert.match(chart, /class="boundary-shade gap"/);
  // Undefined-boundary interpretation (only the upper boundary defined).
  const upperOnly = {
    boundaries: {
      rows: Array.from({ length: 10 }, (_, index) => ({
        m: index + 1,
        eligible: 440,
        successes: 0,
        failures: 440,
        lower: null,
        upper: { value: 10 + index, raw: 9 + index, determinants: [{ team: "B", year: 2011, points: 9 + index }] },
      })),
      sampleSize: 440,
      seasonCount: 22,
      maxPlayed: 10,
    },
    trajectory: { team: "Test", played: 10, points: [3, 6, 9, 12, 13, 14, 14, 14, 14, 14] },
  };
  page.context.syntheticResult = upperOnly;
  page.run('renderSummary({ team: "Test", year: 2026, objective: "avoid-relegation", customK: null }, syntheticResult)');
  assert.equal(page.run("lastSummary.region"), "upper-only");
  assert.equal(page.run("lastSummary.lower"), null);
  assert.match(
    page.element("summary-interpretation").textContent,
    /only the upper boundary is defined/,
  );
});

test("boundaries page: language switch rerenders results in Italian", () => {
  const page = loadPage("boundaries.html");
  choose(page, "Inter", "avoid-relegation");
  page.run('setLanguage("it")');
  assert.equal(page.rootElement.lang, "it");
  assert.match(
    page.element("status").textContent,
    /Riferimento: 22 stagioni idonee/,
  );
  assert.match(page.element("summary-rows").innerHTML, /Partite giocate/);
  assert.match(
    page.element("summary-interpretation").textContent,
    /campione di riferimento/,
  );
});

test("boundaries page: CSV export carries engine values and determinants", async () => {
  const page = loadPage("boundaries.html");
  choose(page, "Inter", "avoid-relegation");
  let captured;
  page.context.URL = {
    createObjectURL(blob) {
      captured = blob;
      return "blob:test";
    },
    revokeObjectURL() {},
  };
  page.run("exportBoundaries()");
  const parsed = page.run(
    "parseCSV(" + JSON.stringify(await captured.text()) + ")",
  );
  const header = plain(parsed[0]);
  assert.deepEqual(header.slice(0, 7), [
    "focus_season",
    "team",
    "objective",
    "custom_k",
    "window_seasons",
    "matches",
    "focus_points",
  ]);
  assert.equal(parsed.length, 39); // header + 38 match rows
  const row10 = parsed[10];
  assert.equal(row10[5], "10");
  assert.equal(row10[7], "1"); // L(10) = 1 for avoid relegation
  assert.match(row10[9], /Crotone 2016/); // determinants preserved in full
  // L(1) = -1 stays in the export although it is clipped from the chart.
  assert.equal(parsed[1][7], "-1");
});

test("boundaries page: CSV leaves focus-team quantities empty for unplayed matches", async () => {
  const page = loadPage("boundaries.html");
  enableToggles(page);
  choose(page, "Inter", "avoid-relegation");
  const played = page.run("lastBoundaries.result.trajectory.played");
  assert.ok(played > 0 && played < 38); // incomplete current focus season
  let captured;
  page.context.URL = {
    createObjectURL(blob) {
      captured = blob;
      return "blob:test";
    },
    revokeObjectURL() {},
  };
  page.run("exportBoundaries()");
  const parsed = page.run(
    "parseCSV(" + JSON.stringify(await captured.text()) + ")",
  );
  const header = plain(parsed[0]);
  const column = (name) => header.indexOf(name);
  assert.equal(parsed.length, 39); // header + all 38 boundary rows
  for (const [index, row] of parsed.slice(1).entries()) {
    const m = index + 1;
    // Historical boundaries, determinants and reference-sample counts are
    // exported for every match count, played or not.
    assert.notEqual(row[column("lower_boundary")], "");
    assert.notEqual(row[column("upper_boundary")], "");
    assert.match(row[column("lower_determinants")], /\d{4}/);
    assert.equal(Number(row[column("eligible_observations")]), 440);
    if (m <= played) {
      // Played matches keep their points and their engine classification.
      assert.notEqual(row[column("focus_points")], "");
      assert.equal(
        row[column("focus_region")],
        page.run(
          `classifyPoints(lastBoundaries.result.trajectory.points[${m - 1}], lastBoundaries.result.boundaries.rows[${m - 1}])`,
        ),
      );
    } else {
      // Unplayed matches: no focus points and no invented historical region.
      assert.equal(row[column("focus_points")], "");
      assert.equal(row[column("focus_region")], "");
    }
  }
});
