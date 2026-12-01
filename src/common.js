// Shared source for both standalone pages. Run python3 scripts/build-pages.py after editing.
const DATA = JSON.parse(document.getElementById("embedded-data").textContent);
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

function opponentStrengths(season, mode) {
  const clubCount = season.teams.length,
    matchCount = season.matches.length;
  const homeStrength = new Array(matchCount),
    awayStrength = new Array(matchCount);
  const currentPoints = new Array(clubCount).fill(0),
    gamesPlayed = new Array(clubCount).fill(0);
  const finalPoints = new Array(clubCount).fill(0);
  if (mode === 1) {
    for (const [, home, away, homeGoals, awayGoals] of season.matches) {
      finalPoints[home] += pointsForScore(homeGoals, awayGoals);
      finalPoints[away] += pointsForScore(awayGoals, homeGoals);
    }
  }
  for (let index = 0; index < matchCount; index++) {
    const [, home, away, homeGoals, awayGoals] = season.matches[index];
    if (mode === 1) {
      homeStrength[index] = finalPoints[home];
      awayStrength[index] = finalPoints[away];
    } else if (mode === 2) {
      homeStrength[index] = gamesPlayed[home]
        ? currentPoints[home] / gamesPlayed[home]
        : 0;
      awayStrength[index] = gamesPlayed[away]
        ? currentPoints[away] / gamesPlayed[away]
        : 0;
    }
    currentPoints[home] += pointsForScore(homeGoals, awayGoals);
    currentPoints[away] += pointsForScore(awayGoals, homeGoals);
    gamesPlayed[home]++;
    gamesPlayed[away]++;
  }
  return [homeStrength, awayStrength];
}

function buildTable(season, matches, mode = 0) {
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
  const [homeStrength, awayStrength] = mode
    ? opponentStrengths(season, mode)
    : [[], []];
  for (let index = 0; index < season.matches.length; index++) {
    const [, home, away, homeGoals, awayGoals] = season.matches[index];
    for (const [clubIndex, goalsFor, goalsAgainst] of [
      [home, homeGoals, awayGoals],
      [away, awayGoals, homeGoals],
    ]) {
      const club = clubs[clubIndex];
      if (club.g >= matches) continue;
      club.g++;
      club.sum += mode
        ? clubIndex === home
          ? awayStrength[index]
          : homeStrength[index]
        : 0;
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
      sched: mode ? club.sum / club.g : null,
    }))
    .sort(
      (a, b) =>
        b.p - a.p ||
        b.gf - b.ga - (a.gf - a.ga) ||
        b.gf - a.gf ||
        a.name.localeCompare(b.name),
    );
}

function standardizeSchedule(standings) {
  const strengths = standings
    .map((club) => club.sched)
    .filter((value) => value != null);
  const mean =
    strengths.reduce((sum, value) => sum + value, 0) / (strengths.length || 1);
  const variance =
    strengths.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) /
    (strengths.length || 1);
  const deviation = Math.sqrt(variance);
  for (const club of standings)
    club.z = deviation > 0 ? (club.sched - mean) / deviation : 0;
  return standings;
}

function fitScheduleBeta(clubs) {
  if (clubs.length < 2) return 0;
  let meanPoints = 0,
    meanSchedule = 0;
  for (const club of clubs) {
    meanPoints += club.p;
    meanSchedule += club.z;
  }
  meanPoints /= clubs.length;
  meanSchedule /= clubs.length;
  let covariance = 0,
    variance = 0;
  for (const club of clubs) {
    covariance += (club.p - meanPoints) * (club.z - meanSchedule);
    variance += (club.z - meanSchedule) * (club.z - meanSchedule);
  }
  return variance > 0 ? covariance / variance : 0;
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
  return `${season.matches.length} matches through ${season.matches.at(-1)?.[0] || "no completed results"}; clubs have ${Math.min(...counts)}–${Math.max(...counts)} games`;
}

function updateCoverage() {
  $("coverage").textContent =
    `${DATA.seasons.length} included seasons, ${DATA.seasons.reduce((total, season) => total + season.matches.length, 0).toLocaleString()} match results. Missing wartime seasons 1943–44 and 1944–45 are not filled.`;
}

let updating = false;
let mManual = false;
async function refresh() {
  if (updating) return;
  updating = true;
  $("refresh").disabled = true;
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
        if (!mManual && Number($("season").value) === CURRENT_YEAR)
          $("m").value = defaultMatches(next);
        updateCoverage();
        draw();
        $("importstatus").textContent =
          `Open Matchday: ${coverage()}. Checked ${new Date().toLocaleString()}. Updates checked hourly while open.`;
        success = true;
        break;
      } catch (error) {
        console.warn("Results refresh failed", url, error.message);
      }
    }
    if (!success)
      $("importstatus").textContent =
        `Update unavailable. Retaining ${coverage()} from the embedded or last successful snapshot.`;
  } finally {
    updating = false;
    $("refresh").disabled = false;
  }
}

function initializePage() {
  $("season").innerHTML = DATA.seasons
    .slice()
    .reverse()
    .map((season) => `<option value="${season.y}">${label(season.y)}</option>`)
    .join("");
  updateCoverage();
  $("excluded").textContent =
    "Excluded seasons: " +
    DATA.excluded
      .map((season) => label(season.year) + ": " + season.reasons.join("; "))
      .join(" · ");
  const current = DATA.seasons.find((season) => season.y === CURRENT_YEAR);
  $("snapshot-coverage").textContent =
    `The embedded current-season snapshot contains ${coverage(current)}.`;
  $("m").value = defaultMatches(current);
  $("m").addEventListener("input", () => {
    mManual = true;
  });
  $("refresh").onclick = refresh;
  draw();
  $("importstatus").textContent =
    `Embedded Open Matchday snapshot: ${coverage()}. Checking updates…`;
  refresh();
  setInterval(refresh, 3600000);
}
