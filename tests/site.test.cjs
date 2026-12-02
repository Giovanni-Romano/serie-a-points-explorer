const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPage } = require("./helpers.cjs");
const root = path.resolve(__dirname, "..");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("overview and single-position analysis agree in every adjustment mode", () => {
  const overview = loadPage("overview.html"),
    analysis = loadPage("analysis.html");
  for (const mode of [0, 1, 2]) {
    overview.context.mode = mode;
    analysis.context.mode = mode;
    const model = overview.run("calculateOverview(12,2026,new Set(),mode)");
    const raw = overview.run("buildTable(DATA.seasons.at(-1),12)");
    assert.deepEqual(
      model.target.map((club) => club.name),
      raw.map((club) => club.name),
    );
    for (const club of model.target) {
      analysis.context.position = club.pos;
      const comparison = analysis.run(
        'calculateComparison(position,12,2026,mode,"")',
      );
      assert.equal(club.p, comparison.observedPoints);
      assert.equal(club.raw, comparison.target.p);
      assert.deepEqual(
        plain(
          model.historical
            .filter((item) => item.pos === club.pos)
            .map((item) => [item.year, item.name, item.p]),
        ),
        plain(comparison.seasons.map((item) => [item.year, item.name, item.p])),
      );
    }
  }
  overview.element("sch").value = "2";
  overview.run("draw()");
  assert.equal(overview.element("raw-legend").hidden, false);
  assert.match(overview.element("chart").innerHTML, /class="plot-raw"/);
});

test("language changes rerender numeric results without changing inputs and persist with theme", () => {
  const storage = new Map();
  const page = loadPage("analysis.html", { storage });
  page.element("sch").value = "2";
  page.element("p").value = "20";
  page.run("draw()");
  const before = page.run('calculateComparison(1,12,2026,2,"20").benchmark');
  page.run('setLanguage("it");setTheme("dark")');
  assert.equal(page.rootElement.lang, "it");
  assert.equal(page.rootElement.dataset.theme, "dark");
  assert.equal(page.element("p").value, "20");
  assert.equal(page.element("sch").value, "2");
  assert.match(page.element("results-title").textContent, /Posizione/);
  assert.match(page.element("result").innerHTML, /Punti corretti/);
  assert.equal(
    page.run('calculateComparison(1,12,2026,2,"20").benchmark'),
    before,
  );
  assert.equal(page.run("number(10.5,1)"), "10,5");
  const next = loadPage("overview.html", { storage });
  assert.equal(next.rootElement.lang, "it");
  assert.equal(next.rootElement.dataset.theme, "dark");
  assert.match(
    next.element("results-title").textContent,
    /Punti per posizione/,
  );
});

test("every static interface translation key has an Italian translation", () => {
  const page = loadPage("index.html");
  const keys = new Set();
  for (const name of ["index", "overview", "analysis", "methodology", "data"]) {
    const html = fs
      .readFileSync(path.join(root, name + ".html"), "utf8")
      .split('<script id="app-code">')[0];
    for (const match of html.matchAll(
      /data-i18n(?:-label|-placeholder)?="([^"]+)"/g,
    ))
      keys.add(match[1]);
  }
  page.context.keys = [...keys];
  assert.deepEqual(
    plain(page.run("keys.filter(key=>!Object.hasOwn(ITALIAN,key))")),
    [],
  );
});

test("data page reports coverage without replacing the containing section", () => {
  const page = loadPage("data.html");
  assert.match(page.element("archive-coverage").textContent, /87 seasons/);
  assert.equal(page.element("coverage").textContent, "");
  assert.equal(page.element("archive-seasons").textContent, "87");
  page.run('setLanguage("it")');
  assert.match(page.element("archive-coverage").textContent, /87 stagioni/);
  assert.match(page.element("excluded").innerHTML, /una squadra compare/);
});

test("overview CSV contains corrected and raw points and matching historical shares", async () => {
  const page = loadPage("overview.html");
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
  page.run("exportOverview()");
  const [header, first] = (await captured.text()).split("\n");
  assert.match(header, /raw_points/);
  assert.match(header, /schedule_correction_points/);
  const row = page.run(
    "parseCSV(" + JSON.stringify(header + "\n" + first) + ")[1]",
  );
  assert.equal(Number(row[6]), Number(row[4]) + Number(row[5]));
  assert.ok(
    Math.abs(Number(row[8]) + Number(row[9]) + Number(row[10]) - 1) < 1e-10,
  );
});
