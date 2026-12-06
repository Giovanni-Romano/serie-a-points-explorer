const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");

function loadPage(filename, options = {}) {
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
      dataset: {},
      attributes: {},
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      getAttribute(name) {
        return this.attributes[name] ?? null;
      },
      hidden: false,
      children: [],
      textContent: "",
      _html: "",
      offsetHeight: 400,
      classList: {
        _classes: new Set(),
        add(...names) {
          for (const name of names) this._classes.add(name);
        },
        remove(...names) {
          for (const name of names) this._classes.delete(name);
        },
        toggle(name, force) {
          const has = this._classes.has(name);
          const next = force === undefined ? !has : Boolean(force);
          if (next) this._classes.add(name);
          else this._classes.delete(name);
          return next;
        },
        contains(name) {
          return this._classes.has(name);
        },
      },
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
  const dataMatch = html.match(
    /<script id="embedded-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  element("embedded-data").textContent = dataMatch?.[1] || "{}";
  const storage = options.storage || new Map();
  const rootElement = {
    lang:
      options.language || storage.get("serie-a-observatory.language") || "en",
    dataset: { theme: storage.get("serie-a-observatory.theme") || "light" },
  };
  const context = vm.createContext({
    document: {
      documentElement: rootElement,
      querySelectorAll: () => [],
      addEventListener() {},
      getElementById: element,
      createElement: () => element(Symbol()),
      createElementNS: () => element(Symbol()),
      body: {
        dataset: {
          pageTitle: html.match(/data-page-title="([^"]*)"/)?.[1] || "",
        },
        appendChild() {},
      },
    },
    window: {},
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
    },
    console: { warn() {} },
    fetch: async () => ({ ok: false, status: 404 }),
    AbortSignal,
    URL,
    Blob,
    setTimeout() {},
    setInterval() {},
  });
  const run = (script) => vm.runInContext(script, context);
  run(
    (html.match(/<script id="app-code">\s*([\s\S]*?)<\/script>/) ||
      html.match(/<script>\s*([\s\S]*?)<\/script>/))[1],
  );
  const data = JSON.parse(element("embedded-data").textContent);
  const current = data.seasons?.find((season) => season.y === 2026);
  const csv = [
    "date,home,away,ft_home,ft_away",
    ...(current?.matches || []).map((match) =>
      [
        match[0],
        current.teams[match[1]],
        current.teams[match[2]],
        match[3],
        match[4],
      ].join(","),
    ),
  ].join("\n");
  return {
    element,
    context,
    run,
    html,
    data,
    csv,
    current,
    storage,
    rootElement,
  };
}
module.exports = { loadPage };
