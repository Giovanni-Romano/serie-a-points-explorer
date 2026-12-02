// Shared source for both standalone pages. Run python3 scripts/build-pages.py after editing.
const DATA = JSON.parse(document.getElementById("embedded-data")?.textContent || "{}");
const CURRENT_YEAR = 2026;
const SOURCE_URLS = [
  "https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/ITA_1_serie-a/results_2627.csv",
  "https://cdn.jsdelivr.net/gh/oladeeayo/open-matchday@master/data/ITA_1_serie-a/results_2627.csv",
];
const CANON = {
  "AC Milan": "Milan",
  "AS Roma": "Roma",
  "Bologna FC": "Bologna",
  "Cagliari Calcio": "Cagliari",
  "Como Calcio": "Como",
  "ACF Fiorentina": "Fiorentina",
  "Frosinone Calcio": "Frosinone",
  "Genoa CFC": "Genoa",
  "Genova 1893 Circolo del Calcio": "Genoa",
  "Juventus FC": "Juventus",
  "Lazio Roma": "Lazio",
  "AS Livorno": "Livorno",
  "US Livorno": "Livorno",
  "A.C.R. Messina": "Messina",
  "FC Messina": "Messina",
  "AC Monza": "Monza",
  "SSC Napoli": "Napoli",
  "Parma AC": "Parma",
  "Parma FC": "Parma",
  "Pisa SC": "Pisa",
  "Sassuolo Calcio": "Sassuolo",
  "Torino FC": "Torino",
  "Udinese Calcio": "Udinese",
  "US Cremonese": "Cremonese",
  "US Lecce": "Lecce",
  "AC Venezia": "Venezia",
  "Lanerossi Vicenza": "Vicenza",
  "Vicenza Calcio": "Vicenza",
  "Salernitana Calcio 1919": "Salernitana",
  "Salernitana Sport": "Salernitana",
  Internazionale: "Inter",
  "FC Internazionale Milano": "Inter",
};
const canon = (name) => (Object.hasOwn(CANON, name) ? CANON[name] : name);
function pointsForScore(goalsFor, goalsAgainst) {
  return goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
}

function buildTable(season, matches) {
  if (!season) return null;
  const clubs = season.teams.map((name) => ({
    name,
    w: 0,
    d: 0,
    l: 0,
    gf: 0,
    ga: 0,
    g: 0,
    sum: 0,
  }));
  for (let index = 0; index < season.matches.length; index++) {
    const [, home, away, homeGoals, awayGoals] = season.matches[index];
    for (const [clubIndex, goalsFor, goalsAgainst] of [
      [home, homeGoals, awayGoals],
      [away, awayGoals, homeGoals],
    ]) {
      const club = clubs[clubIndex];
      if (club.g >= matches) continue;
      club.g++;
      club.gf += goalsFor;
      club.ga += goalsAgainst;
      club.w += +(goalsFor > goalsAgainst);
      club.d += +(goalsFor === goalsAgainst);
      club.l += +(goalsFor < goalsAgainst);
    }
  }
  if (clubs.some((club) => club.g < matches)) return null;
  return clubs
    .map((club) => ({
      ...club,
      p: 3 * club.w + club.d,
      sched: null,
    }))
    .sort(
      (a, b) =>
        b.p - a.p ||
        b.gf - b.ga - (a.gf - a.ga) ||
        b.gf - a.gf ||
        a.name.localeCompare(b.name),
    );
}

const $ = (id) => document.getElementById(id);
const label = (year) => year + "–" + String(year + 1).slice(-2);
const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

function wireTips(chart) {
  let tooltip = $("chart-tip");
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.id = "chart-tip";
    tooltip.className = "chart-tip";
    document.body.appendChild(tooltip);
  }
  const show = (circle, x, y) => {
    tooltip.textContent = circle.getAttribute("data-tip");
    tooltip.style.display = "block";
    tooltip.style.left =
      Math.max(
        8,
        Math.min(x + 12, window.innerWidth - tooltip.offsetWidth - 8),
      ) + "px";
    tooltip.style.top =
      Math.max(
        8,
        Math.min(y + 12, window.innerHeight - tooltip.offsetHeight - 8),
      ) + "px";
    tooltip.style.display = "block";
  };
  const hide = () => {
    tooltip.style.display = "none";
  };
  hide();
  for (const circle of chart.querySelectorAll("circle[data-tip]")) {
    circle.setAttribute("tabindex", "0");
    circle.setAttribute("aria-label", circle.getAttribute("data-tip"));
    const title = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "title",
    );
    title.textContent = circle.getAttribute("data-tip");
    circle.appendChild(title);
    circle.addEventListener("mouseenter", (event) =>
      show(circle, event.clientX, event.clientY),
    );
    circle.addEventListener("mousemove", (event) =>
      show(circle, event.clientX, event.clientY),
    );
    circle.addEventListener("mouseleave", hide);
    circle.addEventListener("focus", () => {
      const bounds = circle.getBoundingClientRect();
      show(circle, bounds.right, bounds.bottom);
    });
    circle.addEventListener("blur", hide);
    circle.addEventListener("keydown", (event) => {
      if (event.key === "Escape") hide();
    });
  }
}

function parseCSV(text) {
  const rows = [];
  let row = [],
    value = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index++;
      } else quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else value += character;
  }
  if (quoted) throw Error("Unclosed CSV quote");
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

// Parse and validate fully before mutating application state.
function parseCurrentSeason(
  text,
  today = new Date().toISOString().slice(0, 10),
) {
  const rows = parseCSV(text);
  const headers = rows.shift()?.map((cell) => cell.trim());
  const required = ["date", "home", "away", "ft_home", "ft_away"];
  if (
    !headers ||
    required.some((column) => !headers.includes(column)) ||
    new Set(headers).size !== headers.length
  ) {
    throw Error("Unexpected source columns");
  }
  const matches = [],
    names = new Set(),
    seen = new Set();
  for (const row of rows) {
    if (row.length !== headers.length) throw Error("Incomplete CSV row");
    const result = Object.fromEntries(
      headers.map((column, index) => [column, row[index].trim()]),
    );
    const date = result.date;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date + "T12:00:00Z")) ||
      new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date ||
      date < `${CURRENT_YEAR}-07-01` ||
      date > `${CURRENT_YEAR + 1}-06-30`
    ) {
      throw Error("Expected valid current-season dates");
    }
    if (!result.ft_home && !result.ft_away) continue;
    if (!/^\d+$/.test(result.ft_home) || !/^\d+$/.test(result.ft_away))
      throw Error("Invalid full-time goals");
    if (date > today) throw Error("Future completed result");
    const home = canon(result.home),
      away = canon(result.away);
    if (!home || !away || home === away) throw Error("Invalid teams");
    const fixture = JSON.stringify([home, away]);
    if (seen.has(fixture)) throw Error("Duplicate fixture");
    seen.add(fixture);
    names.add(home);
    names.add(away);
    const homeGoals = Number(result.ft_home),
      awayGoals = Number(result.ft_away);
    if (!Number.isSafeInteger(homeGoals) || !Number.isSafeInteger(awayGoals))
      throw Error("Invalid full-time goals");
    matches.push([date, home, away, homeGoals, awayGoals]);
  }
  if (names.size !== 20 || !matches.length)
    throw Error("Expected results covering all 20 clubs");
  const teams = [...names].sort();
  matches.sort((a, b) => a[0].localeCompare(b[0]));
  return {
    y: CURRENT_YEAR,
    teams,
    matches: matches.map(([date, home, away, homeGoals, awayGoals]) => [
      date,
      teams.indexOf(home),
      teams.indexOf(away),
      homeGoals,
      awayGoals,
    ]),
    source: "open-matchday",
  };
}

function validateSnapshot(previous, next) {
  if (
    JSON.stringify([...previous.teams].sort()) !==
    JSON.stringify([...next.teams].sort())
  ) {
    throw Error("Unexpected club roster");
  }
  const fixtureKeys = (season) =>
    season.matches.map((match) =>
      JSON.stringify([season.teams[match[1]], season.teams[match[2]]]),
    );
  const nextFixtures = new Set(fixtureKeys(next));
  if (
    next.matches.length < previous.matches.length ||
    fixtureKeys(previous).some((key) => !nextFixtures.has(key))
  ) {
    throw Error("Older or incomplete snapshot");
  }
}

function gameCounts(season) {
  const counts = season.teams.map(() => 0);
  for (const [, home, away] of season.matches) {
    counts[home]++;
    counts[away]++;
  }
  return counts;
}

function defaultMatches(season) {
  return Math.max(1, Math.min(42, ...gameCounts(season)));
}

function coverage(
  season = DATA.seasons.find((season) => season.y === CURRENT_YEAR),
) {
  const counts = gameCounts(season);
  const min = Math.min(...counts), max = Math.max(...counts);
  return t(min === max
    ? (min === 1 ? "{matches} results through {date} · {min} match per club" : "{matches} results through {date} · {min} matches per club")
    : "{matches} results through {date} · {min}–{max} matches per club", {
    matches: number(season.matches.length),
    date: season.matches.at(-1)
      ? displayDate(season.matches.at(-1)[0])
      : t("No completed results"),
    min,
    max,
  });
}
function updateCoverage() {
  if (!DATA.seasons) return;
  if ($("archive-coverage"))
    $("archive-coverage").textContent = t(
      "Archive includes {seasons} seasons and {matches} results.",
      {
        seasons: number(DATA.seasons.length),
        matches: number(
          DATA.seasons.reduce(
            (total, season) => total + season.matches.length,
            0,
          ),
        ),
      },
    );
}
let updating = false,
  mManual = false,
  lastRefreshTime = null,
  refreshFailed = false;
function updateFeedStatus() {
  if (!DATA.seasons || !$("importstatus")) return;
  let status = coverage();
  if (updating) status += " · " + t("Checking for updates…");
  else if (refreshFailed)
    status += " · " + t("Updates unavailable. Showing the saved snapshot.");
  else if (lastRefreshTime)
    status +=
      " · " +
      t("Latest results checked {time}.", {
        time: new Intl.DateTimeFormat(
          siteLanguage === "it" ? "it-IT" : "en-GB",
          { hour: "2-digit", minute: "2-digit" },
        ).format(lastRefreshTime),
      });
  $("importstatus").textContent = status;
}
async function refresh() {
  if (updating) return;
  updating = true;
  $("refresh").disabled = true;
  updateFeedStatus();
  let success = false;
  try {
    for (const url of SOURCE_URLS) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(12000),
          cache: "no-cache",
        });
        if (!response.ok) throw Error("HTTP " + response.status);
        const next = parseCurrentSeason(await response.text());
        const index = DATA.seasons.findIndex(
          (season) => season.y === CURRENT_YEAR,
        );
        validateSnapshot(DATA.seasons[index], next);
        DATA.seasons[index] = next;
        if ($("m") && !mManual && Number($("season")?.value) === CURRENT_YEAR)
          $("m").value = defaultMatches(next);
        updateCoverage();
        draw();
        lastRefreshTime = new Date();
        success = true;
        break;
      } catch (error) {
        console.warn("Results refresh failed", url, error.message);
      }
    }
  } finally {
    updating = false;
    refreshFailed = !success;
    $("refresh").disabled = false;
    updateFeedStatus();
  }
}
function initializePage() {
  $("season").innerHTML = DATA.seasons
    .slice()
    .reverse()
    .map((season) => `<option value="${season.y}">${label(season.y)}</option>`)
    .join("");
  $("m").value = defaultMatches(
    DATA.seasons.find((season) => season.y === CURRENT_YEAR),
  );
  $("m").addEventListener("input", () => {
    mManual = true;
  });
  $("refresh").onclick = refresh;
  draw();
  updateFeedStatus();
  refresh();
  setInterval(refresh, 3600000);
}
function syncScheduleButtons() {
  const selectedMode = Number($("sch").value);
  for (const mode of [0, 1, 2])
    $("schedule-mode-" + mode).setAttribute(
      "aria-pressed",
      String(selectedMode === mode),
    );
  $("schedule-mode-description").textContent = t([
    "Points from match results, without a schedule correction.",
    "Assess opponents using all available season results, including later matches. The live season uses results so far.",
    "Assess opponents using only information available before each match, including estimates based on previous seasons.",
  ][selectedMode] || "");
}
function initializeScheduleControls(tool) {
  for (const mode of [0, 1, 2])
    $("schedule-mode-" + mode).addEventListener("click", () => {
      $("sch").value = String(mode);
      draw();
      trackFilter(tool);
    });
}
function signedPoints(value) {
  const rounded = Number(value.toFixed(2));
  return (rounded >= 0 ? "+" : "") + number(rounded, 2);
}
function downloadCSV(rows, filename) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => '"' + String(value).replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function trackFilter(tool) {
  try {
    const values = { tool };
    for (const id of ["m", "n", "pos", "season", "p", "era", "size", "sch"])
      if ($(id)) values[id] = $(id).value;
    window.umami?.track("filter", values);
  } catch {
    /* Analytics must not interrupt the analysis. */
  }
}
