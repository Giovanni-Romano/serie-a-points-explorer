const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");

function loadPage(filename) {
  const html = fs.readFileSync(path.resolve(root, filename), "utf8");
  const elements = {};
  function element(id) {
    if (elements[id]) return elements[id];
    const listeners = {};
    return (elements[id] = {
      value:
        {
          n: "1",
          m: "10",
          season: "2026",
          p: "",
          sch: "0",
          era: "2004",
          size: "0",
          pos: "",
        }[id] ?? "",
      style: {},
      hidden: false,
      children: [],
      textContent: "",
      _html: "",
      offsetHeight: 400,
      classList: { add() {}, remove() {} },
      listeners,
      addEventListener(event, callback) {
        (listeners[event] ??= []).push(callback);
      },
      append(child) {
        this.children.push(child);
      },
      appendChild(child) {
        this.children.push(child);
      },
      querySelectorAll() {
        return [];
      },
      get innerHTML() {
        return this._html;
      },
      set innerHTML(value) {
        this._html = value;
        this.children = [];
      },
      click() {},
    });
  }
  element("embedded-data").textContent = html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/,
  )[1];
  const context = vm.createContext({
    document: {
      getElementById: element,
      createElement: () => element(Symbol()),
      createElementNS: () => element(Symbol()),
      body: { appendChild() {} },
    },
    window: {},
    console: { warn() {} },
    fetch: async () => ({ ok: false, status: 404 }),
    AbortSignal,
    URL,
    Blob,
    setTimeout() {},
    setInterval() {},
  });
  const run = (script) => vm.runInContext(script, context);
  run(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
  const data = JSON.parse(element("embedded-data").textContent);
  const current = data.seasons.find((season) => season.y === 2026);
  const csv = [
    "date,home,away,ft_home,ft_away",
    ...current.matches.map((match) =>
      [
        match[0],
        current.teams[match[1]],
        current.teams[match[2]],
        match[3],
        match[4],
      ].join(","),
    ),
  ].join("\n");
  return { element, context, run, html, data, csv, current };
}
module.exports = { loadPage };
