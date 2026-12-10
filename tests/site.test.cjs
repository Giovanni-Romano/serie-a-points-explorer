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
  for (const name of ["index", "overview", "analysis", "methodology", "data", "early-season", "boundaries"]) {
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
  assert.match(page.element("archive-coverage").textContent, /95 seasons/);
  assert.equal(page.element("coverage").textContent, "");
  assert.equal(page.element("archive-seasons").textContent, "95");
  page.run('setLanguage("it")');
  assert.match(page.element("archive-coverage").textContent, /95 stagioni/);
  // After the M4 integration the deployed exclusion register contains only 1945.
  assert.match(page.element("excluded").innerHTML, /1945/);
  assert.match(page.element("excluded").innerHTML, /campionato ufficiale a più fasi/);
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

test("overview season highlighting toggles every matching point and supports the keyboard", () => {
  const page = loadPage("overview.html");
  const points = [2024, 2025, 2024].map((year) => {
    const point = page.element(Symbol());
    point.dataset.season = String(year);
    point.classList.toggle = (name, enabled) => { point[name] = enabled; };
    return point;
  });
  page.element("chart").querySelectorAll = () => points;
  page.run("wireSeasonHighlights()");
  points[0].listeners.click[0]();
  assert.deepEqual(points.map(point => point["is-highlighted"]), [true, false, true]);
  assert.deepEqual(points.map(point => point.getAttribute("aria-pressed")), ["true", "false", "true"]);
  assert.match(page.element("highlight-status").textContent, /2024–25/);
  assert.equal(page.element("highlight-season").value, "2024");
  assert.match(page.element("highlight-season").innerHTML, /value="2025"/);
  assert.equal(page.element("clear-highlight").hidden, false);
  points[2].listeners.click[0]();
  assert.ok(points.every(point => !point["is-highlighted"]));
  assert.equal(page.element("clear-highlight").hidden, true);
  assert.equal(page.element("highlight-season").value, "");
  page.element("highlight-season").value = "2025";
  page.element("highlight-season").listeners.change[0]();
  assert.deepEqual(points.map(point => point["is-highlighted"]), [false, true, false]);
  page.element("clear-highlight").onclick();
  assert.equal(page.element("highlight-season").value, "");
  let prevented = false;
  points[1].listeners.keydown[0]({key: " ", preventDefault() { prevented = true; }});
  assert.equal(prevented, true);
  assert.equal(points[1]["is-highlighted"], true);
  page.run('setLanguage("it");highlightSeason(2025)');
  assert.match(page.element("highlight-status").textContent, /Stagione evidenziata/);
  page.run("highlightSeason(1929)");
  assert.equal(page.element("clear-highlight").hidden, true);
  points[0].listeners.click[0]();
  points[0].listeners.keydown[0]({key: "Escape"});
  assert.equal(page.element("clear-highlight").hidden, true);
});

test("plot controls switch schedule modes without changing comparison settings", () => {
  for (const filename of ["overview.html", "analysis.html"]) {
    const page = loadPage(filename);
    page.element("m").value = "12";
    page.element("season").value = "2026";
    page.element("era").value = "2004";
    page.element("pos").value = "1,4";
    page.element("p").value = "20";
    for (const mode of [1, 2, 0]) {
      page.element("schedule-mode-" + mode).listeners.click[0]();
      assert.equal(page.element("sch").value, String(mode));
      assert.match(page.element("schedule-mode-description").textContent, [
        /without a schedule correction/,
        /including later matches.*results so far/,
        /only information available before each match/,
      ][mode]);
      for (const other of [0, 1, 2])
        assert.equal(page.element("schedule-mode-" + other).getAttribute("aria-pressed"), String(mode === other));
      assert.equal(page.element("m").value, "12");
      assert.equal(page.element("season").value, "2026");
      assert.equal(page.element("pos").value, "1,4");
      assert.equal(page.element("p").value, "20");
      assert.match(page.element("chart").innerHTML, mode ? /Adjusted points/ : /Points/);
    }
    page.element("schedule-mode-2").listeners.click[0]();
    page.run('setLanguage("it")');
    assert.equal(page.element("schedule-mode-2").getAttribute("aria-pressed"), "true");
    assert.match(page.element("schedule-mode-description").textContent, /prima di ogni partita/);
    assert.match(page.element("chart").innerHTML, /Punti corretti/);
  }
});

test('coverage displays a single match count when every club has played equally', () => {
  const page=loadPage('overview.html');
  page.run('testSeason={teams:["A","B"],matches:[["2026-11-29",0,1,1,0]]}');
  assert.match(page.run('coverage(testSeason)'),/1 match per club/);
  assert.doesNotMatch(page.run('coverage(testSeason)'),/1–1/);
  page.run('setLanguage("it")');
  assert.match(page.run('coverage(testSeason)'),/1 partita per squadra/);
  assert.match(page.run('coverage()'),/12–13/);
});

test('compared historical points use exact positions even when a current marker overlaps', () => {
  const page=loadPage('overview.html');
  const historical=page.element(Symbol());historical.dataset.season='2019';
  for(const [key,value] of Object.entries({'data-base-x':107,'data-center-x':100,cx:107,cy:50,r:4.3})) historical.setAttribute(key,value);
  const target=page.element(Symbol());
  for(const [key,value] of Object.entries({cx:100,cy:50,r:5.7})) target.setAttribute(key,value);
  page.element('chart').querySelectorAll=selector=>selector==='circle[data-season]'?[historical]:[target];
  page.run('highlightSeason(2019)');
  assert.equal(historical.getAttribute('cx'),'100');
  assert.equal(historical.getAttribute('cy'),'50');
  assert.equal(historical.getAttribute('r'),'4.3');
  assert.equal(target.getAttribute('cx'),'100');
  page.run('highlightSeason(null)');
  assert.equal(historical.getAttribute('cx'),'107');
});

test('comparison line follows highlighted points in position order and clears with selection', () => {
  const page=loadPage('overview.html');
  const points=[[3,300,50],[1,100,40],[2,200,60]].map(([position,x,y])=>{
    const point=page.element(Symbol());point.dataset.season='2019';
    point.setAttribute('data-position',position);point.setAttribute('cx',x);point.setAttribute('cy',y);
    return point;
  });
  page.element('chart').querySelectorAll=selector=>selector==='circle[data-season]'?points:[];
  page.run('highlightSeason(2019)');
  assert.equal(page.element('highlight-season-line').getAttribute('d'),'M100,40 L200,60 L300,50');
  assert.equal(page.element('highlight-line-legend').hidden,false);
  page.run('highlightSeason(null)');
  assert.equal(page.element('highlight-season-line').getAttribute('d'),'');
  assert.equal(page.element('highlight-line-legend').hidden,true);
  page.element('chart').querySelectorAll=selector=>selector==='circle[data-season]'?[points[0]]:[];
  page.run('highlightSeason(2019)');
  assert.equal(page.element('highlight-season-line').getAttribute('d'),'');
});

test('current-season line follows displayed target points in every adjustment mode', () => {
  const page=loadPage('overview.html');
  page.element('pos').value='1,4,20';
  for(const mode of [0,1,2]) {
    page.element('sch').value=String(mode);page.run('draw()');
    const svg=page.element('chart').innerHTML;
    const path=svg.match(/<path id="current-season-line"[^>]* d="([^"]*)"/)[1];
    const points=[...svg.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="5.7" class="plot-target"/g)];
    assert.equal(path,points.map((point,i)=>`${i?'L':'M'}${point[1]},${point[2]}`).join(' '));
    assert.equal(points.length,3);
  }
  page.element('pos').value='1';page.run('draw()');
  assert.match(page.element('chart').innerHTML,/<path id="current-season-line"[^>]* d=""/);
});

test("methodology contents sidebar is well formed and its fragments exist", () => {
  for (const file of [
    path.join(root, "methodology.html"),
    path.join(root, "src", "pages", "methodology.html"),
  ]) {
    const html = fs.readFileSync(file, "utf8");
    const aside = html.match(/<aside class="contents"[^>]*>([\s\S]*?)<\/aside>/);
    assert.ok(aside, `contents sidebar missing in ${file}`);
    const links = [...aside[1].matchAll(/<a href="(#[^"]+)"[^>]*>/g)].map(
      (match) => match[1],
    );
    assert.deepEqual(links, [
      "#tables",
      "#archive",
      "#adjustment",
      "#model",
      "#model",
      "#priors",
      "#early-signals",
      "#boundaries",
      "#validation",
    ]);
    for (const href of new Set(links))
      assert.match(
        html,
        new RegExp(`id="${href.slice(1)}"`),
        `missing section ${href} in ${file}`,
      );
    // Regression: an inserted link must not swallow the next anchor's opening
    // tag (the aside only ever contains back-to-back <a> elements).
    assert.doesNotMatch(aside[1], /<\/a>[^<]*href="/);
  }
  // The sidebar entries translate in both languages: every data-i18n key of
  // the contents links has an Italian translation.
  const page = loadPage("methodology.html");
  const keys = [...page.html.matchAll(/<a href="#[^"]+" data-i18n="([^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.ok(keys.includes("Historical boundaries"));
  page.context.keys = keys;
  assert.deepEqual(
    plain(page.run("keys.filter(key=>!Object.hasOwn(ITALIAN,key))")),
    [],
  );
});
