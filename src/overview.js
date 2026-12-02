let lastOverview = null;
let highlightedSeason = null;

function highlightSeason(year) {
  const chart = $("chart");
  const points = [...chart.querySelectorAll("circle[data-season]")];
  highlightedSeason = points.some((point) => Number(point.dataset.season) === year)
    ? year
    : null;
  chart.classList.toggle("has-season-highlight", highlightedSeason !== null);
  for (const point of points) {
    const selected = Number(point.dataset.season) === highlightedSeason;
    point.classList.toggle("is-highlighted", selected);
    point.setAttribute("aria-pressed", String(selected));
    if (point.getAttribute("data-base-x") !== null) {
      point.setAttribute("cx", point.getAttribute(selected ? "data-center-x" : "data-base-x"));
    }
  }
  const selectedPoints = points
    .filter(point => Number(point.dataset.season) === highlightedSeason)
    .sort((a, b) => Number(a.getAttribute("data-position")) - Number(b.getAttribute("data-position")));
  $("highlight-season-line")?.setAttribute("d", selectedPoints.length < 2 ? "" : selectedPoints.map((point, index) =>
    `${index ? "L" : "M"}${point.getAttribute("cx")},${point.getAttribute("cy")}`,
  ).join(" "));
  $("highlight-line-legend").hidden = selectedPoints.length < 2;
  $("highlight-status").textContent = highlightedSeason === null
    ? ""
    : t("Highlighted season: {season}", { season: label(highlightedSeason) });
  $("highlight-season").value = highlightedSeason === null ? "" : String(highlightedSeason);
  $("clear-highlight").hidden = highlightedSeason === null;
}

function wireSeasonHighlights() {
  const points = [...$("chart").querySelectorAll("circle[data-season]")];
  const years = [...new Set(points.map((point) => Number(point.dataset.season)))].sort((a, b) => b - a);
  $("highlight-season").innerHTML = `<option value="">${t("No highlight")}</option>` +
    years.map((year) => `<option value="${year}">${label(year)}</option>`).join("");
  $("highlight-season").disabled = !years.length;
  for (const point of points) {
    point.setAttribute("role", "button");
    const toggle = () => highlightSeason(
      highlightedSeason === Number(point.dataset.season)
        ? null
        : Number(point.dataset.season),
    );
    point.addEventListener("click", toggle);
    point.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
      if (event.key === "Escape") highlightSeason(null);
    });
  }
  highlightSeason(highlightedSeason);
}
function showError(
  message = t(
    "Enter a whole number of matches between 1 and 42 and valid positions between 1 and 20.",
  ),
) {
  $("chart-error").textContent = message;
  $("chart-error").hidden = false;
  $("chart").style.display = "none";
  $("results-title").textContent = t("Points by league position");
  $("overview-rows").innerHTML = "";
  $("export").disabled = true;
  $("highlight-season").innerHTML = `<option value="">${t("No highlight")}</option>`;
  $("highlight-season").disabled = true;
  highlightSeason(null);
  lastOverview = null;
}
function parsePositions(text) {
  const positions = new Set();
  if (!text.trim()) return positions;
  for (const token of text.split(",")) {
    const match = token.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) throw Error("Invalid position range");
    const start = Number(match[1]),
      end = Number(match[2] ?? match[1]);
    if (start < 1 || end > 20 || end < start)
      throw Error("Invalid position range");
    for (let position = start; position <= end; position++)
      positions.add(position);
  }
  return positions;
}
function calculateOverview(matches, year, selectedPositions, scheduleMode = 0) {
  const season = DATA.seasons.find((season) => season.y === year);
  const standings = season && adjustedTable(season, matches, scheduleMode);
  if (!standings) return null;
  const positions = selectedPositions.size
    ? [...selectedPositions].sort((a, b) => a - b)
    : Array.from({ length: standings.length }, (_, index) => index + 1);
  const keep = (club) => positions.includes(club.pos);
  const point = (club, index, year) => ({
    pos: index + 1,
    name: club.name,
    raw: club.p,
    correction: scheduleMode ? club.correction : 0,
    p: club.p + (scheduleMode ? club.correction : 0),
    year,
  });
  const target = standings
    .map((club, index) => point(club, index, year))
    .filter(keep);
  const historical = [];
  const era = Number($("era").value),
    leagueSize = Number($("size").value);
  for (const historicalSeason of DATA.seasons) {
    if (
      historicalSeason.y === year ||
      historicalSeason.y < era ||
      (leagueSize && historicalSeason.teams.length !== leagueSize)
    )
      continue;
    const table = adjustedTable(historicalSeason, matches, scheduleMode);
    if (table)
      table.forEach((club, index) => {
        const entry = point(club, index, historicalSeason.y);
        if (keep(entry)) historical.push(entry);
      });
  }
  if (!historical.length && !target.length) return null;
  return { positions, target, historical };
}
function calculatePercentages(positions, target, historical, scheduleMode = 0) {
  const epsilon = scheduleMode ? 1e-9 : 0;
  return positions.map((position) => {
    const points = target.find((club) => club.pos === position)?.p;
    const past = historical.filter((club) => club.pos === position);
    if (!Number.isFinite(points) || !past.length) return [null, null, null];
    return [
      past.filter((club) => club.p > points + epsilon).length / past.length,
      past.filter((club) => Math.abs(club.p - points) <= epsilon).length /
        past.length,
      past.filter((club) => club.p < points - epsilon).length / past.length,
    ];
  });
}
function renderOverview(
  { positions, target, historical },
  matches,
  scheduleMode = 0,
) {
  const left = 64,
    right = 978,
    top = 28,
    bottom = 492;
  const minPosition = positions[0],
    maxPosition = positions.at(-1);
  const values = [...historical, ...target].map((club) => club.p);
  if (scheduleMode) values.push(...target.map((club) => club.raw));
  const minPoints = scheduleMode
    ? Math.min(...values) - 2
    : Math.max(0, Math.min(...values) - 2);
  const maxPoints = Math.max(...values) + 3;
  const x = (position) =>
    minPosition === maxPosition
      ? (left + right) / 2
      : left +
        30 +
        ((position - minPosition) / (maxPosition - minPosition)) *
          (right - left - 60);
  const y = (points) =>
    bottom - ((points - minPoints) / (maxPoints - minPoints)) * (bottom - top);
  let svg = "";
  for (let index = 0; index <= 5; index++) {
    const tick = minPoints + ((maxPoints - minPoints) * index) / 5;
    const value = scheduleMode ? tick : Math.round(tick);
    svg += `<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" class="chart-grid"/><text x="${left - 14}" y="${y(value) + 4}" font-size="14" text-anchor="end">${number(value, scheduleMode ? 1 : 0)}</text>`;
  }
  for (const position of positions)
    svg += `<text x="${x(position)}" y="${bottom + 25}" text-anchor="middle" font-size="14">${position}</text>`;
  svg += `<text x="${(left + right) / 2}" y="${bottom + 58}" text-anchor="middle" font-size="14">${t(scheduleMode ? "Raw-table position" : "League position")}</text><text x="${left}" y="16" font-size="13">${t(scheduleMode ? "Adjusted points" : "Points after {matches} matches", { matches })}</text>`;
  const groups = new Map();
  for (const club of historical) {
    const key = club.pos + "|" + club.p;
    const group = groups.get(key) || [];
    group.push(club);
    groups.set(key, group);
  }
  const columnWidth =
    minPosition === maxPosition
      ? 100
      : (right - left - 60) / (maxPosition - minPosition);
  // Keep the connecting line below the historical and current-season markers.
  const currentPoints = target.slice().sort((a, b) => a.pos - b.pos);
  const currentPath = currentPoints.length < 2 ? "" : currentPoints.map((club, index) =>
    `${index ? "L" : "M"}${x(club.pos)},${y(club.p)}`,
  ).join(" ");
  svg += `<path id="current-season-line" class="current-comparison-line" d="${currentPath}" aria-hidden="true"/>`;
  svg += '<path id="highlight-season-line" class="historical-comparison-line" d="" aria-hidden="true"/>';
  for (const group of groups.values()) {
    group.sort((a, b) => a.year - b.year);
    group.forEach((club, index) => {
      const jitter =
        group.length === 1
          ? 0
          : (index - (group.length - 1) / 2) *
            Math.min(7, (columnWidth * 0.65) / group.length);
      const tip = t("{club} ({season}; {points} {unit})", {
        club: club.name,
        season: label(club.year),
        points: number(club.p, scheduleMode ? 1 : 0),
        unit: t(scheduleMode ? "adjusted points" : "points"),
      });
      svg += `<circle cx="${x(club.pos) + jitter}" cy="${y(club.p)}" r="4.3" class="plot-historical" fill-opacity="0.36" data-position="${club.pos}" data-base-x="${x(club.pos) + jitter}" data-center-x="${x(club.pos)}" data-season="${club.year}" data-tip="${escapeHTML(tip)}"/>`;
    });
  }
  for (const club of target) {
    if (scheduleMode) {
      const tip = t("{club}: {points} unadjusted points", {
        club: club.name,
        points: number(club.raw),
      });
      svg += `<line x1="${x(club.pos)}" x2="${x(club.pos)}" y1="${y(club.raw)}" y2="${y(club.p)}" stroke="var(--raw)" stroke-opacity="0.65"/><circle cx="${x(club.pos)}" cy="${y(club.raw)}" r="4" class="plot-raw" stroke-width="1.5" data-tip="${escapeHTML(tip)}"/>`;
    }
    const tip = t("{club} ({season}; {points} {unit})", {
      club: club.name,
      season: label(club.year),
      points: number(club.p, scheduleMode ? 1 : 0),
      unit: t(scheduleMode ? "adjusted points" : "points"),
    });
    svg += `<circle cx="${x(club.pos)}" cy="${y(club.p)}" r="5.7" class="plot-target" stroke="var(--surface)" stroke-width="1.2" data-tip="${escapeHTML(tip)}"/>`;
  }
  $("chart").innerHTML = svg;
  wireTips($("chart"));
  wireSeasonHighlights();
  $("chart").style.display = "";
  $("chart-error").hidden = true;
  $("raw-legend").hidden = !scheduleMode;
  $("correction-legend").hidden = !scheduleMode;
}
function renderOverviewTable(model, scheduleMode) {
  const { positions, target, historical } = model;
  const headings = [
    "Position",
    "Club",
    "Unadjusted points",
    ...(scheduleMode ? ["Correction", "Adjusted points"] : []),
    "More points",
    "Same points",
    "Fewer points",
  ];
  $("overview-head").innerHTML =
    "<tr>" +
    headings
      .map(
        (heading, index) =>
          `<th${index === 1 ? ' class="club"' : ""}>${t(heading)}</th>`,
      )
      .join("") +
    "</tr>";
  const percentages = calculatePercentages(
    positions,
    target,
    historical,
    scheduleMode,
  );
  $("overview-rows").innerHTML = positions
    .map((position, index) => {
      const club = target.find((club) => club.pos === position);
      const shares = percentages[index].map((value) =>
        value === null ? "—" : number(value * 100) + "%",
      );
      return `<tr><td class="rank">${position}</td><td class="club">${club ? escapeHTML(club.name) : "—"}</td><td>${club ? number(club.raw) : "—"}</td>${scheduleMode ? `<td>${club ? signedPoints(club.correction) : "—"}</td><td class="points">${club ? number(club.p, 1) : "—"}</td>` : ""}${shares.map((value) => `<td>${value}</td>`).join("")}</tr>`;
    })
    .join("");
}
function draw() {
  syncScheduleButtons();
  const matches = Number($("m").value),
    year = Number($("season").value),
    scheduleMode = Number($("sch").value);
  $("chart").innerHTML = "";
  if (
    !Number.isInteger(matches) ||
    matches < 1 ||
    matches > 42 ||
    ![0, 1, 2].includes(scheduleMode)
  ) {
    showError();
    return;
  }
  let positions;
  try {
    positions = parsePositions($("pos").value);
  } catch {
    showError();
    return;
  }
  let model;
  try {
    model = calculateOverview(matches, year, positions, scheduleMode);
  } catch {
    showError(
      t(
        "The schedule estimate could not be calculated. Choose Unadjusted points or try another season.",
      ),
    );
    return;
  }
  if (!model) {
    showError(
      t(
        "No comparison is available for these filters. Try fewer matches or a broader historical period.",
      ),
    );
    return;
  }
  renderOverview(model, matches, scheduleMode);
  renderOverviewTable(model, scheduleMode);
  $("status").textContent = t("{season} · after {matches} matches per club", {
    season: label(year),
    matches,
  });
  $("results-title").textContent = t("Points by league position");
  $("export").disabled = false;
  lastOverview = { model, matches, year, scheduleMode };
}
function exportOverview() {
  if (!lastOverview) return;
  const { model, year, matches, scheduleMode } = lastOverview;
  const shares = calculatePercentages(
    model.positions,
    model.target,
    model.historical,
    scheduleMode,
  );
  const rows = [
    [
      "season",
      "matches",
      "raw_table_position",
      "club",
      "raw_points",
      "schedule_correction_points",
      "displayed_points",
      "historical_count",
      "higher_share",
      "equal_share",
      "lower_share",
      "schedule_mode",
    ],
  ];
  model.positions.forEach((position, index) => {
    const club = model.target.find((club) => club.pos === position);
    rows.push([
      label(year),
      matches,
      position,
      club?.name || "",
      club?.raw ?? "",
      club?.correction ?? "",
      club?.p ?? "",
      model.historical.filter((club) => club.pos === position).length,
      ...shares[index].map((value) => value ?? ""),
      scheduleMode,
    ]);
  });
  downloadCSV(rows, "serie-a-league-overview.csv");
}
for (const id of ["m", "pos", "season", "era", "size", "sch"])
  $(id).addEventListener("input", () => {
    draw();
    trackFilter("overview");
  });
$("export").onclick = exportOverview;
$("clear-highlight").onclick = () => highlightSeason(null);
$("highlight-season").addEventListener("change", () => {
  const value = $("highlight-season").value;
  highlightSeason(value === "" ? null : Number(value));
});
initializeScheduleControls("overview");
initializePage();
