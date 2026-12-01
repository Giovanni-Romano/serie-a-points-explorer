let comparison = [];
const formatSignedPoints = (value) =>
  `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;

function showAnalysisError(
  message = "Stats cannot be computed. Check Matches (M), Position (n), Test points (P), and the selected historical cohort.",
) {
  $("result").classList.add("error");
  $("result").textContent = message;
  $("evidence-error").textContent = message;
  $("evidence-error").style.display = "block";
  $("evidenceTable").style.display = "none";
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
  const format = (value) => (scheduleMode ? value.toFixed(1) : String(value));
  const who = target
    ? `${target.name} (${label(year)})`
    : `${label(year)} (not archived)`;
  const rows = manualPoints
    ? [
        ["Test points (P; hypothetical)", points],
        ...(target ? [[`${who} — observed raw points`, target.p]] : []),
      ]
    : [[who, points]];
  if (scheduleMode)
    rows.push(
      ["Schedule correction (points)", formatSignedPoints(targetCorrection)],
      [
        manualPoints ? "Adjusted test points" : "Adjusted points",
        benchmark.toFixed(1),
      ],
    );
  rows.push(
    ["Historical seasons", count],
    [scheduleMode ? "Mean (adj.)" : "Mean", mean.toFixed(1)],
    [scheduleMode ? "Median (adj.)" : "Median", format(median)],
    ...(!scheduleMode ? [["Mode", format(mode)]] : []),
    ["Range (min–max)", `${format(min)}–${format(max)}`],
  );
  const mixColor = (percent, color) =>
    "rgb(" +
    color
      .map((channel) =>
        Math.round(channel + ((255 - channel) * Math.min(50, percent)) / 50),
      )
      .join(",") +
    ")";
  $("result").innerHTML =
    "<table><tbody>" +
    rows
      .map(
        ([heading, value]) =>
          `<tr><th>${escapeHTML(heading)}</th><td>${escapeHTML(value)}</td></tr>`,
      )
      .join("") +
    [
      ["Lower (≤)", lower, [41, 128, 185]],
      ["Higher (≥)", higher, [192, 57, 43]],
    ]
      .map(
        ([heading, value, color]) =>
          `<tr><th>${heading}</th><td style="background:${mixColor((value / count) * 100, color)}">${((value / count) * 100).toFixed(1)}% (${value})</td></tr>`,
      )
      .join("") +
    "</tbody></table>";
}

function renderEvidence(seasons, scheduleMode, position, matches) {
  $("clubHead").textContent =
    `Club in position ${position} after ${matches} matches`;
  $("pointsHead").textContent = scheduleMode ? "Adjusted points" : "Points";
  $("scheduleHead").hidden = !scheduleMode;
  $("scheduleHead").textContent = "Correction (pts)";
  for (const club of seasons.slice().reverse()) {
    const row = document.createElement("tr");
    const values = [
      label(club.year),
      club.name,
      scheduleMode ? club.p.toFixed(1) : club.p,
      ...(scheduleMode ? [formatSignedPoints(club.correction)] : []),
      `${club.w}–${club.d}–${club.l}`,
      club.clubs,
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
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
  const plottedPoints = [benchmark, ...trend.map((club) => club.p)];
  if (scheduleMode && target) plottedPoints.push(target.p);
  const topPoints = Math.max(...plottedPoints) + 3;
  const bottomPoints = Math.min(...plottedPoints) - 2;
  const x = (value) => 60 + ((value - minYear) / (maxYear - minYear)) * 900;
  const y = (value) =>
    500 - ((value - bottomPoints) / (topPoints - bottomPoints)) * 460;
  let svg = "";
  for (let index = 0; index <= 4; index++) {
    const value = bottomPoints + ((topPoints - bottomPoints) * index) / 4;
    svg += `<line x1="60" x2="960" y1="${y(value)}" y2="${y(value)}" stroke="#ddd"/><text x="10" y="${y(value) + 5}" font-size="14">${value.toFixed(1)}</text>`;
  }
  svg += `<line x1="60" x2="960" y1="${y(benchmark)}" y2="${y(benchmark)}" stroke="#d36930" stroke-width="2"/>`;
  if (scheduleMode && target) {
    const description = `${target.name}: ${target.p} raw points`;
    svg += `<line id="raw-points-line" x1="60" x2="960" y1="${y(target.p)}" y2="${y(target.p)}" stroke="#2980b9" stroke-width="2" stroke-dasharray="8 5" aria-label="${escapeHTML(description)}"><title>${escapeHTML(description)}</title></line>`;
  }
  for (const club of seasons) {
    const tip = `${club.name} (${label(club.year)}; ${club.p.toFixed(1)} ${scheduleMode ? "adj." : "points"})`;
    svg += `<circle cx="${x(club.year)}" cy="${y(club.p)}" r="6.5" fill="#237c60" fill-opacity="0.6" data-tip="${escapeHTML(tip)}"></circle>`;
  }
  if (target) {
    const tip = `${target.name} (${label(year)}; ${observedPoints.toFixed(1)} ${scheduleMode ? "adj." : "points"}) · observed target season`;
    svg += `<circle cx="${x(year)}" cy="${y(observedPoints)}" r="8" fill="#c0392b" stroke="#7f1d1a" stroke-width="1" data-tip="${escapeHTML(tip)}"></circle>`;
  }
  svg += `<text x="60" y="535">${minYear}</text><text x="960" y="535">${maxYear}</text><text x="${x(year)}" y="516" fill="#d36930" text-anchor="middle">${year}</text><text x="450" y="550">Season start year</text><text x="10" y="18">${scheduleMode ? "Adj. points" : "Points"}</text>`;
  $("chart").innerHTML = svg;
  wireTips($("chart"));
  $("chart").style.height = $("result").offsetHeight + "px";
}

function draw() {
  const position = Number($("n").value),
    matches = Number($("m").value);
  const year = Number($("season").value),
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
  } catch (error) {
    showAnalysisError(`Schedule adjustment unavailable: ${error.message}`);
    return;
  }
  if (!result) {
    const rawTable = buildTable(
      DATA.seasons.find((season) => season.y === year),
      matches,
    );
    showAnalysisError(
      scheduleMode && !rawTable?.[position - 1]
        ? "Schedule adjustment needs the archived team's first M fixtures. Choose raw points to test P without an archived schedule."
        : undefined,
    );
    return;
  }
  comparison = result.seasons;
  $("result").classList.remove("error");
  $("evidenceTable").style.display = "block";
  $("evidence-error").style.display = "none";
  $("export").disabled = false;
  $("results-title").textContent = scheduleMode
    ? `Schedule-adjusted (${result.scheduleName}) at position ${position} after ${matches} matches`
    : `Points at position ${position} after ${matches} matches`;
  $("status").textContent = result.target
    ? `${label(year)}: ${result.target.name}, ${result.target.p} reconstructed points after ${matches} games.`
    : "Target archive does not cover this position/match count. Testing the supplied points P.";
  if (result.manualPoints)
    $("status").textContent += ` Comparing hypothetical P = ${result.points}.`;
  $("trend-legend").textContent =
    `Dots: historical seasons; red dot: observed target season; solid orange line: ${scheduleMode ? "adjusted " : ""}${result.manualPoints ? "hypothetical test" : "target"} points.`;
  if (scheduleMode && result.target)
    $("trend-legend").textContent +=
      ` Dashed blue line: ${result.target.name}'s raw points (${result.target.p}).`;
  $("schedule-note").hidden = !scheduleMode;
  $("schedule-note").textContent = scheduleMode
    ? "Model-based estimate; early-season ratings are uncertain. Historical percentages are descriptive, not confidence levels. " +
      (scheduleMode === 1
        ? "Using latest results reassesses earlier matches with all results available in that season. Live-season values can change as new results arrive."
        : "Using results before each match assesses opponents using earlier dates only. Later results do not change that assessment.")
    : "";
  if (scheduleMode)
    $("schedule-note").textContent +=
      result.priorSourceYear !== null
        ? ` Starting ratings use ${label(result.priorSourceYear)} results, allowing team strength to change. Clubs without recent top-flight results have less certain starting ratings.`
        : " No usable earlier-season results are available; starting team ratings are equal.";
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
  const csv = rows
    .map((row) =>
      row
        .map((value) => '"' + String(value).replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "serie-a-comparison.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const id of ["n", "m", "season", "p", "sch", "era", "size"]) {
  $(id).addEventListener("input", () => {
    draw();
    try {
      window.umami?.track("filter", {
        tool: "analysis",
        n: $("n").value,
        m: $("m").value,
        season: $("season").value,
        p: $("p").value,
        era: $("era").value,
        size: $("size").value,
      });
    } catch (error) {
      /* Analytics must not interrupt the tool. */
    }
  });
}
$("export").onclick = exportComparison;
initializePage();
