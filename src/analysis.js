let comparison = [];

function showAnalysisError(
  message = t(
    "Check the position, matches played and benchmark points. The benchmark must be between 0 and three times the matches played.",
  ),
) {
  $("result").classList.add("error");
  $("result").textContent = message;
  $("evidence-error").textContent = message;
  $("evidence-error").hidden = false;
  $("evidenceTable").hidden = true;
  $("status").textContent = "";
  $("results-title").textContent = "";
  $("export").disabled = true;
  $("schedule-note").textContent = "";
  $("schedule-note").hidden = true;
}

function calculateComparison(
  position,
  matches,
  year,
  scheduleMode,
  testPoints,
) {
  const season = DATA.seasons.find((season) => season.y === year);
  const targetTable = adjustedTable(season, matches, scheduleMode);
  const target = targetTable?.[position - 1];
  if (scheduleMode && !target) return null;
  const manualPoints = testPoints !== "";
  const points = manualPoints ? Number(testPoints) : target?.p;
  if (!Number.isInteger(points) || points < 0 || points > 3 * matches)
    return null;

  const historicalTables = [];
  const era = Number($("era").value),
    leagueSize = Number($("size").value);
  for (const historicalSeason of DATA.seasons) {
    if (
      historicalSeason.y === year ||
      historicalSeason.y < era ||
      (leagueSize && historicalSeason.teams.length !== leagueSize)
    )
      continue;
    const standings = adjustedTable(historicalSeason, matches, scheduleMode);
    if (!standings) continue;
    historicalTables.push({
      standings,
      year: historicalSeason.y,
      clubs: historicalSeason.teams.length,
    });
  }
  const targetCorrection = scheduleMode ? target.correction : 0;
  const benchmark = points + targetCorrection;
  const observedPoints = target ? target.p + targetCorrection : null;
  const seasons = [];
  for (const historical of historicalTables) {
    const club = historical.standings[position - 1];
    if (!club) continue;
    seasons.push({
      ...club,
      p: scheduleMode ? club.p + club.correction : club.p,
      raw: club.p,
      correction: scheduleMode ? club.correction : null,
      year: historical.year,
      clubs: historical.clubs,
    });
  }
  if (!seasons.length) return null;
  const sorted = seasons.map((club) => club.p).sort((a, b) => a - b);
  const count = seasons.length;
  const frequencies = new Map();
  let mode = sorted[0],
    modeCount = 0;
  for (const value of sorted) {
    const frequency = (frequencies.get(value) || 0) + 1;
    frequencies.set(value, frequency);
    if (frequency > modeCount) {
      modeCount = frequency;
      mode = value;
    }
  }
  return {
    target,
    manualPoints,
    points,
    benchmark,
    observedPoints,
    targetCorrection,
    priorSourceYear: scheduleMode ? seasonPrior(season).sourceYear : null,
    seasons,
    scheduleName: [
      "",
      "Using latest results",
      "Using results before each match",
    ][scheduleMode],
    statistics: {
      count,
      mode,
      min: sorted[0],
      max: sorted[count - 1],
      median:
        (sorted[Math.floor((count - 1) / 2)] + sorted[Math.floor(count / 2)]) /
        2,
      mean: sorted.reduce((sum, value) => sum + value, 0) / count,
      lower: seasons.filter(
        (club) => club.p <= benchmark + (scheduleMode ? 1e-9 : 0),
      ).length,
      higher: seasons.filter(
        (club) => club.p >= benchmark - (scheduleMode ? 1e-9 : 0),
      ).length,
    },
  };
}

function renderMetrics(result, year, scheduleMode) {
  const {
    target,
    manualPoints,
    points,
    benchmark,
    targetCorrection,
    statistics,
  } = result;
  const { count, mean, median, mode, min, max, lower, higher } = statistics;
  const decimals = scheduleMode ? 1 : 0;
  const headline = manualPoints
    ? t("Hypothetical benchmark")
    : target?.name || t("No archived club");
  const detail = scheduleMode
    ? `<div class="metric-breakdown"><div><span>${t("Unadjusted points")}</span><strong>${number(points)}</strong></div><div><span>${t("Correction")}</span><strong>${signedPoints(targetCorrection)}</strong></div></div>`
    : "";
  const rows = [
    [t("Sample size"), number(count)],
    [t("Mean"), number(mean, 1)],
    [t("Median"), number(median, 1)],
    ...(!scheduleMode ? [[t("Mode"), number(mode)]] : []),
    [t("Range"), number(min, decimals) + "–" + number(max, decimals)],
  ];
  $("result").innerHTML =
    `<p class="eyebrow">${t(scheduleMode ? "Adjusted points" : "Points")}</p><h3 class="metric-club">${escapeHTML(headline)}</h3><div class="metric-season">${label(year)}</div><div class="metric-main">${number(benchmark, decimals)}</div><p class="metric-label">${t("Points after {matches} matches", { matches: $("m").value })}</p>${detail}${manualPoints && target ? `<p class="metric-season">${t("Observed club")}: ${escapeHTML(target.name)} · ${number(target.p)} ${t("unadjusted points")}</p>` : ""}<dl class="metric-list">${rows.map(([heading, value]) => `<div><dt>${heading}</dt><dd>${value}</dd></div>`).join("")}</dl><div class="percent-pair"><div><strong>${number((lower / count) * 100, 1)}%</strong><span>${t("At or below the benchmark")} (${lower})</span></div><div><strong>${number((higher / count) * 100, 1)}%</strong><span>${t("At or above the benchmark")} (${higher})</span></div></div>`;
}
function renderEvidence(seasons, scheduleMode, position, matches) {
  $("clubHead").textContent = t("Club");
  $("pointsHead").textContent = t(scheduleMode ? "Adjusted points" : "Points");
  $("scheduleHead").hidden = !scheduleMode;
  $("scheduleHead").textContent = t("Correction (pts)");
  $("evidence-description").textContent = t(
    "{count} historical seasons · target season excluded",
    { count: seasons.length },
  );
  for (const club of seasons.slice().reverse()) {
    const row = document.createElement("tr");
    const values = [
      label(club.year),
      club.name,
      number(club.p, scheduleMode ? 1 : 0),
      ...(scheduleMode ? [signedPoints(club.correction)] : []),
      `${club.w}–${club.d}–${club.l}`,
      club.clubs,
    ];
    values.forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (index === 1) cell.className = "club";
      if (index === 2) cell.className = "points";
      row.append(cell);
    });
    $("rows").append(row);
  }
}
function renderTrend(result, year, scheduleMode) {
  const { target, benchmark, observedPoints, seasons } = result;
  const trend = seasons.slice();
  if (target) trend.push({ ...target, p: observedPoints, year });
  const minYear = Math.min(year, ...trend.map((club) => club.year));
  const maxYear = Math.max(
    year,
    ...trend.map((club) => club.year),
    minYear + 1,
  );
  const values = [benchmark, ...trend.map((club) => club.p)];
  if (scheduleMode && target) values.push(target.p);
  const top = Math.max(...values) + 3,
    bottom = Math.min(...values) - 2;
  const x = (value) => 64 + ((value - minYear) / (maxYear - minYear)) * 884;
  const y = (value) => 488 - ((value - bottom) / (top - bottom)) * 446;
  let svg = "";
  for (let index = 0; index <= 4; index++) {
    const value = bottom + ((top - bottom) * index) / 4;
    svg += `<line x1="64" x2="948" y1="${y(value)}" y2="${y(value)}" class="chart-grid"/><text x="45" y="${y(value) + 5}" text-anchor="end" font-size="16">${number(value, 1)}</text>`;
  }
  svg += `<line x1="64" x2="948" y1="${y(benchmark)}" y2="${y(benchmark)}" stroke="var(--accent)" stroke-width="2" aria-label="${t("Benchmark")}"/>`;
  if (scheduleMode && target) {
    const description = t("{club}: {points} unadjusted points", {
      club: target.name,
      points: number(target.p),
    });
    svg += `<line id="raw-points-line" x1="64" x2="948" y1="${y(target.p)}" y2="${y(target.p)}" stroke="var(--raw)" stroke-width="2" stroke-dasharray="8 5" aria-label="${escapeHTML(description)}"><title>${escapeHTML(description)}</title></line>`;
  }
  for (const club of seasons) {
    const tip = t("{club} ({season}; {points} {unit})", {
      club: club.name,
      season: label(club.year),
      points: number(club.p, scheduleMode ? 1 : 0),
      unit: t(scheduleMode ? "adjusted points" : "points"),
    });
    svg += `<circle cx="${x(club.year)}" cy="${y(club.p)}" r="6" class="plot-historical" fill-opacity="0.7" data-tip="${escapeHTML(tip)}"/>`;
  }
  if (target) {
    const tip =
      t("{club} ({season}; {points} {unit})", {
        club: target.name,
        season: label(year),
        points: number(observedPoints, scheduleMode ? 1 : 0),
        unit: t(scheduleMode ? "adjusted points" : "points"),
      }) +
      " · " +
      t("observed target season");
    svg += `<circle cx="${x(year)}" cy="${y(observedPoints)}" r="8" class="plot-target" stroke="var(--surface)" stroke-width="2" data-tip="${escapeHTML(tip)}"/>`;
  }
  svg += `<text x="64" y="521" font-size="16">${minYear}</text><text x="948" y="521" text-anchor="end" font-size="16">${maxYear}</text><text x="506" y="551" text-anchor="middle" font-size="15">${t("Year the season began")}</text><text x="64" y="23" font-size="15">${t(scheduleMode ? "Adjusted points" : "Points")}</text>`;
  $("chart").innerHTML = svg;
  wireTips($("chart"));
}
function draw() {
  const position = Number($("n").value),
    matches = Number($("m").value),
    year = Number($("season").value),
    scheduleMode = Number($("sch").value);
  comparison = [];
  $("rows").innerHTML = "";
  $("chart").innerHTML = "";
  if (
    !Number.isInteger(position) ||
    position < 1 ||
    position > 20 ||
    !Number.isInteger(matches) ||
    matches < 1 ||
    matches > 42 ||
    !DATA.seasons.some((season) => season.y === year) ||
    ![0, 1, 2].includes(scheduleMode)
  ) {
    showAnalysisError();
    return;
  }
  let result;
  try {
    result = calculateComparison(
      position,
      matches,
      year,
      scheduleMode,
      $("p").value,
    );
  } catch {
    showAnalysisError(
      t(
        "The schedule estimate could not be calculated. Choose no adjustment or try another season.",
      ),
    );
    return;
  }
  if (!result) {
    const raw = buildTable(
      DATA.seasons.find((season) => season.y === year),
      matches,
    );
    showAnalysisError(
      scheduleMode && !raw?.[position - 1]
        ? t(
            "Schedule adjustment needs the archived club’s first M fixtures. Choose no adjustment to test points without an archived schedule.",
          )
        : undefined,
    );
    return;
  }
  comparison = result.seasons;
  $("result").classList.remove("error");
  $("evidenceTable").hidden = false;
  $("evidence-error").hidden = true;
  $("export").disabled = false;
  $("results-title").textContent = t(
    "Position {position} after {matches} matches",
    { position, matches },
  );
  $("mode-label").textContent = scheduleModeName(scheduleMode);
  $("status").textContent = result.target
    ? t("{club} · {points} unadjusted points after {matches} matches", {
        club: result.target.name,
        points: number(result.target.p),
        matches,
      })
    : "";
  if (result.manualPoints)
    $("status").textContent +=
      " " +
      t("Testing a hypothetical benchmark of {points} points.", {
        points: number(result.points),
      });
  $("trend-legend").textContent = t(
    scheduleMode && result.target
      ? "Orange line: benchmark; dashed blue line: the selected club’s unadjusted points."
      : "Orange line: selected benchmark.",
  );
  $("schedule-note").hidden = !scheduleMode;
  $("schedule-note").textContent = scheduleMode
    ? t("Model-based estimate")
    : "";
  renderMetrics(result, year, scheduleMode);
  renderTrend(result, year, scheduleMode);
  renderEvidence(comparison, scheduleMode, position, matches);
}
function exportComparison() {
  const scheduleMode = Number($("sch").value);
  const rows = [
    [
      "season",
      "club",
      scheduleMode ? "adjusted_points" : "points",
      ...(scheduleMode ? ["schedule_correction_points"] : []),
      "raw_points",
      "wins",
      "draws",
      "losses",
      "league_size",
      ...(scheduleMode ? ["schedule_mode", "schedule_model"] : []),
    ],
    ...comparison.map((club) => [
      label(club.year),
      club.name,
      scheduleMode ? +club.p.toFixed(2) : club.p,
      ...(scheduleMode ? [+club.correction.toFixed(2)] : []),
      club.raw,
      club.w,
      club.d,
      club.l,
      club.clubs,
      ...(scheduleMode
        ? [scheduleMode === 1 ? "ex-post" : "in-season", SCHEDULE_MODEL]
        : []),
    ]),
  ];
  downloadCSV(rows, "serie-a-position-comparison.csv");
}
for (const id of ["n", "m", "season", "p", "sch", "era", "size"])
  $(id).addEventListener("input", () => {
    draw();
    trackFilter("analysis");
  });
$("export").onclick = exportComparison;
initializePage();
