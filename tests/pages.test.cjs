const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { loadPage } = require("./helpers.cjs");
const plain = (value) => JSON.parse(JSON.stringify(value));
const settle = () => new Promise(setImmediate);

for (const filename of ["index.html", "analysis.html"]) {
  test(`${filename}: refresh rejects fewer completed results despite unplayed rows`, async () => {
    const page = loadPage(filename);
    await settle();
    const lines = page.csv.split("\n");
    page.context.feed = [
      ...lines.slice(0, 51),
      ...Array(100).fill("2027-01-01,Milan,Inter,,"),
    ].join("\n");
    page.context.fetch = async () => ({
      ok: true,
      text: async () => page.context.feed,
    });
    await page.run("refresh()");
    assert.deepEqual(
      plain(page.run("DATA.seasons.find(season => season.y === 2026)")),
      page.current,
    );
    assert.match(
      page.element("importstatus").textContent,
      /Update unavailable/,
    );
    assert.equal(page.element("refresh").disabled, false);
  });

  test(`${filename}: valid refresh preserves controls and accepts quoted BOM CSV`, async () => {
    const page = loadPage(filename);
    await settle();
    page.element("season").value = "2025";
    page.element("m").value = "19";
    page.element("p").value = "0";
    page.context.feed =
      "\uFEFF" +
      page.csv
        .split("\n")
        .map((line) =>
          line
            .split(",")
            .map((cell) => `"${cell}"`)
            .join(","),
        )
        .join("\n");
    let attempts = 0;
    page.context.fetch = async () =>
      ++attempts === 1
        ? { ok: false, status: 500 }
        : { ok: true, text: async () => page.context.feed };
    await page.run("refresh()");
    assert.equal(attempts, 2);
    assert.equal(page.element("season").value, "2025");
    assert.equal(page.element("m").value, "19");
    assert.equal(page.element("p").value, "0");
    assert.match(page.element("importstatus").textContent, /Checked/);
    assert.match(page.element("snapshot-coverage").textContent, /2026-11-29/);
  });

  test(`${filename}: CSV validation rejects bad dates, scores, fixtures and aliases`, () => {
    const page = loadPage(filename);
    const lines = page.csv.split("\n");
    const invalid = [
      page.csv + "\n" + lines[1],
      page.csv.replace(/2026-\d\d-\d\d/, "2026-11-31"),
      page.csv.replace(lines[1], lines[1].replace(/,\d+,\d+$/, ",1,")),
      page.csv + "\n2027-01-01,Milan,Inter,1,0",
      page.csv.replace(lines[1], lines[1].split(",").slice(0, 4).join(",")),
    ];
    const interLine = lines.find((line) => line.includes(",Inter,"));
    invalid.push(
      page.csv + "\n" + interLine.replace(",Inter,", ",Internazionale,"),
    );
    for (const feed of invalid) {
      page.context.feed = feed;
      assert.throws(() => page.run("parseCurrentSeason(feed, '2026-12-01')"));
    }
  });
}

test("defaults use minimum club games, rather than average fixture count", () => {
  const page = loadPage("index.html");
  assert.equal(
    page.run(
      'defaultMatches({teams:["A","B","C"], matches:[["2026-11-01",0,1,1,0],["2026-11-02",0,1,1,0]]})',
    ),
    1,
  );
  const season = structuredClone(page.current);
  // Removing a match from a 12-game club leaves a 12-game average but an 11-game minimum.
  const counts = page.run("gameCounts(DATA.seasons.at(-1))");
  season.matches.splice(
    season.matches.findIndex(
      (match) => counts[match[1]] === 12 || counts[match[2]] === 12,
    ),
    1,
  );
  page.context.season = season;
  assert.equal(page.run("defaultMatches(season)"), 11);
});

test("overview rejects malformed ranges and shows unavailable comparisons for missing positions", () => {
  const page = loadPage("index.html");
  for (const value of ["1-2-3", "1,,2", "1,", "0", "21", "4-2", "-1", "1.5"]) {
    page.context.positions = value;
    assert.throws(() => page.run("parsePositions(positions)"));
  }
  assert.deepEqual(
    plain(page.run('[...parsePositions("1, 3-5")]')),
    [1, 3, 4, 5],
  );
  assert.deepEqual(
    plain(page.run("calculatePercentages([17], [], [{pos:17,p:10}])")),
    [[null, null, null]],
  );
  assert.deepEqual(
    plain(
      page.run(
        "calculatePercentages([1], [{pos:1,p:10}], [{pos:1,p:9},{pos:1,p:10},{pos:1,p:11}])",
      ),
    ),
    [[1 / 3, 1 / 3, 1 / 3]],
  );
  page.element("season").value = "1935";
  page.run("draw()");
  assert.equal(
    page.run("calculateOverview(12, 1935, new Set()).positions.length"),
    16,
  );
  page.element("pos").value = "17-20";
  page.run("draw()");
  assert.equal(
    (page.element("chart").innerHTML.match(/>–<\/text>/g) || []).length,
    12,
  );
});

test("adjusted evidence columns align, and raw mode hides schedule header", () => {
  const page = loadPage("analysis.html");
  for (const mode of [0, 1, 2, 0]) {
    page.element("sch").value = String(mode);
    page.run("draw()");
    assert.equal(
      page.element("rows").children[0].children.length,
      mode ? 6 : 5,
    );
    assert.equal(page.element("scheduleHead").hidden, !mode);
    assert.equal(
      page.element("pointsHead").textContent,
      mode ? "Adjusted points" : "Points",
    );
  }
});

test("hypothetical points do not move or relabel the observed target dot", () => {
  const page = loadPage("analysis.html");
  for (const mode of [0, 1, 2]) {
    page.element("sch").value = String(mode);
    page.element("p").value = "0";
    const model = page.run(
      'calculateComparison(1, 12, 2026, Number($("sch").value), "0")',
    );
    assert.equal(model.points, 0);
    assert.ok(model.observedPoints > model.benchmark);
    page.run("draw()");
    assert.match(page.element("result").innerHTML, /hypothetical/);
    assert.match(page.element("result").innerHTML, /observed raw points/);
    assert.match(page.element("chart").innerHTML, /observed target season/);
    assert.match(page.element("trend-legend").textContent, /hypothetical test/);
  }
  page.element("m").value = "43";
  page.run("draw()");
  assert.equal(page.element("export").disabled, true);
  assert.equal(page.element("rows").children.length, 0);
});

test("raw table reconstruction and comparisons remain unchanged", () => {
  const baseline = require("./fixtures/comparison-baselines.json");
  const page = loadPage("analysis.html");
  // Use the recorded live snapshot so routine data updates do not invalidate formula checks.
  page.context.baselineSeason = baseline.currentSeason;
  page.run(
    "DATA.seasons[DATA.seasons.findIndex(season => season.y === 2026)] = baselineSeason",
  );
  const hash = (value) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");
  for (const fixture of baseline.comparisons) {
    page.element("era").value = String(fixture.era);
    page.element("size").value = String(fixture.size);
    page.context.fixture = fixture;
    const result = page.run(
      'calculateComparison(1, fixture.matches, fixture.year, fixture.mode, "").seasons.map(club => [club.year, club.name, club.raw, club.p, null])',
    );
    assert.equal(hash(result), fixture.sha256, JSON.stringify(fixture));
  }
  const tables = page.run(
    "DATA.seasons.flatMap(season => [1,10,19,30,38,42].map(matches => buildTable(season,matches)))",
  );
  assert.equal(hash(tables), baseline.rawTables);
});

test("adjusted charts include an in-range raw team points line, independently of test points", () => {
  const page = loadPage("analysis.html");
  for (const mode of [1, 2]) {
    page.element("sch").value = String(mode);
    page.element("p").value = "0";
    page.run("draw()");
    const target = page.run(
      "calculateComparison(1, 12, 2026, Number($('sch').value), '0').target",
    );
    const svg = page.element("chart").innerHTML;
    assert.match(svg, /id="raw-points-line"/);
    assert.ok(svg.includes(`${target.name}: ${target.p} raw points`));
    assert.match(page.element("trend-legend").textContent, /Dashed blue line:/);
    assert.match(
      page.element("trend-legend").textContent,
      /adjusted hypothetical test/,
    );
  }
  page.run(
    'renderTrend({target:{name:"Club",p:100},benchmark:1,observedPoints:2,seasons:[{name:"Other",p:3,year:2025}]},2026,1)',
  );
  const line = page
    .element("chart")
    .innerHTML.match(/id="raw-points-line"[^>]+y1="([^"]+)"/);
  assert.ok(Number(line[1]) >= 40 && Number(line[1]) <= 500);
  page.element("sch").value = "0";
  page.run("draw()");
  assert.doesNotMatch(page.element("chart").innerHTML, /raw-points-line/);
  assert.doesNotMatch(
    page.element("trend-legend").textContent,
    /Dashed blue line/,
  );
  page.element("sch").value = "1";
  page.element("m").value = "19";
  page.run("draw()");
  assert.doesNotMatch(page.element("chart").innerHTML, /raw-points-line/);
});

test("adjusted results flag model limits and require an archived schedule", () => {
  const page = loadPage("analysis.html");
  page.element("sch").value = "2";
  page.run("draw()");
  assert.equal(page.element("schedule-note").hidden, false);
  assert.match(page.element("schedule-note").textContent, /earlier dates/);
  assert.match(
    page.element("schedule-note").textContent,
    /not confidence levels/,
  );
  assert.match(
    page.element("result").innerHTML,
    /Schedule correction \(points\)/,
  );
  assert.doesNotMatch(
    page.element("result").innerHTML,
    /Mode \(adj\.\)|Schedule \(z/,
  );
  page.element("m").value = "19";
  page.element("p").value = "20";
  page.run("draw()");
  assert.match(
    page.element("result").textContent,
    /archived team's first M fixtures/,
  );
  assert.equal(page.element("export").disabled, true);
  page.element("sch").value = "0";
  page.run("draw()");
  assert.equal(page.element("export").disabled, false);
  assert.equal(page.element("schedule-note").hidden, true);
});

test("CSV exports corrections in points and identifies the fitted model", () => {
  const page = loadPage("analysis.html");
  page.element("sch").value = "1";
  page.run("draw()");
  let captured;
  page.context.URL = {
    createObjectURL(blob) {
      captured = blob;
      return "blob:test";
    },
    revokeObjectURL() {},
  };
  page.run("exportComparison()");
  return captured.text().then((text) => {
    const [header, row] = text.split("\n");
    assert.match(header, /schedule_correction_points/);
    assert.match(header, /schedule_model/);
    assert.doesNotMatch(header, /schedule_z/);
    assert.match(row, /Davidson MAP/);
    assert.equal(header.split(",").length, row.split(",").length);
  });
});
