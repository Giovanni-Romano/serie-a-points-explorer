// Page presentation for the historical boundaries analysis ("Soglie storiche").
// Calculations live in boundaries-math.js; presentation follows the shared
// patterns in src/common.js. Run python3 scripts/build-pages.py after editing.

const OBJECTIVE_OPTIONS = [
  ["championship", "Championship"],
  ["top-4", "Champions League (Top 4)"],
  ["top-5", "Europa League (Top 5)"],
  ["top-6", "Conference League (Top 6)"],
  ["avoid-relegation", "Avoid relegation"],
  ["custom", "Custom top-k"],
];

const WINDOW_OPTIONS = [0, 5, 10, 15, 20];

const REGION_DESCRIPTIONS = {
  "below-lower":
    "at or below the lower boundary: never historically achieved",
  "above-upper":
    "at or above the upper boundary: never historically failed",
  gap: "in the historical gap between successes and failures",
  between: "between the historical boundaries",
  "lower-only": "only a lower boundary exists (no historical failure)",
  "upper-only": "only an upper boundary exists (no historical success)",
  "no-boundaries": "no historical boundary at this stage",
  "empty-sample": "no eligible historical reference sample",
};

let lastBoundaries = null;
let lastSummary = null;

function focusSeason() {
  return DATA.seasons.find((season) => season.y === Number($("season").value));
}

function objectiveLabel(objective, customK) {
  if (objective === "custom")
    return customK
      ? t("Custom top-{k}", { k: number(customK) })
      : t("Custom top-k");
  const option = OBJECTIVE_OPTIONS.find(([id]) => id === objective);
  return t(option ? option[1] : objective);
}

function populateControls() {
  const seasons = eligibleFocusSeasons(DATA.seasons);
  $("season").innerHTML = seasons
    .slice()
    .reverse()
    .map((season) => `<option value="${season.y}">${label(season.y)}</option>`)
    .join("");
  $("season").value = String(CURRENT_YEAR);
  populateDependentControls("");
  $("objective").innerHTML =
    `<option value="">${t("Select an objective")}</option>` +
    OBJECTIVE_OPTIONS.map(
      ([id, name]) =>
        `<option value="${id}" data-i18n="${name}">${escapeHTML(t(name))}</option>`,
    ).join("");
  $("window").innerHTML = WINDOW_OPTIONS.map((windowSeasons) => {
    const name =
      windowSeasons === 0
        ? "All available seasons"
        : `Previous ${windowSeasons} seasons`;
    return `<option value="${windowSeasons}" data-i18n="${name}">${escapeHTML(t(name))}</option>`;
  }).join("");
}

// Rebuild the team and custom-position lists for the selected focus season.
// The team selection is kept only when the team also plays in that season;
// the custom position always resets and offers 1..N-1.
function populateDependentControls(preserveTeam) {
  const season = focusSeason();
  const teams = season
    ? [...season.teams].sort((a, b) => a.localeCompare(b))
    : [];
  $("team").innerHTML =
    `<option value="">${t("Select a team")}</option>` +
    teams
      .map(
        (name) =>
          `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`,
      )
      .join("");
  $("team").value = teams.includes(preserveTeam) ? preserveTeam : "";
  const clubCount = season ? season.teams.length : 20;
  $("k").innerHTML =
    `<option value="">${t("Select a position")}</option>` +
    Array.from(
      { length: clubCount - 1 },
      (_, index) =>
        `<option value="${index + 1}">${number(index + 1)}</option>`,
    ).join("");
  $("k").value = "";
}

function selectedInputs() {
  const customRaw = $("k").value;
  return {
    year: Number($("season").value),
    team: $("team").value,
    objective: $("objective").value,
    windowSeasons: Number($("window").value),
    customK:
      $("objective").value === "custom" && customRaw !== ""
        ? Number(customRaw)
        : null,
  };
}

function missingSelections({ team, objective, customK }) {
  const missing = [];
  if (!team) missing.push(t("Select a team"));
  if (!objective) missing.push(t("Select an objective"));
  if (objective === "custom" && customK === null)
    missing.push(t("Select a position"));
  return missing;
}

function clearResults() {
  $("legend-team").hidden = true;
  $("legend-lower").hidden = true;
  $("legend-upper").hidden = true;
  $("status").textContent = "";
  $("summary-interpretation").textContent = "";
  $("summary-rows").innerHTML = "";
  $("export").disabled = true;
  lastBoundaries = null;
  lastSummary = null;
}

function showError(message) {
  $("boundaries-error").textContent = message;
  $("boundaries-error").hidden = false;
  $("chart").innerHTML = "";
  clearResults();
}

function showEmptyState(missing, emptySampleMessage) {
  $("boundaries-error").hidden = true;
  $("chart").innerHTML = "";
  $("boundaries-empty").hidden = false;
  $("boundaries-empty").textContent =
    emptySampleMessage ||
    `${missing.join(" · ")} — ${t("choose these to compare cumulative points with the historical boundaries.")}`;
  clearResults();
}

const CHART_BOUNDS = { left: 64, right: 978, top: 30, bottom: 500 };
const MATCH_TICKS = [1, 5, 10, 15, 20, 25, 30, 35, 38];

function chartScales(rows, trajectory) {
  const values = [];
  for (const row of rows) {
    if (row.lower) values.push(row.lower.value, row.lower.raw);
    if (row.upper) values.push(row.upper.value, row.upper.raw);
  }
  if (trajectory) values.push(...trajectory.points);
  // The visible plotting range starts at 0: negative cumulative points are
  // not attainable. Boundaries below 0 (a valid L of -1) are clipped from the
  // drawing and remain in the summary, tooltips of drawn points and CSV.
  const maxPoints = Math.max(3, ...values) + 4;
  // Rounded, evenly spaced ticks following the site's nice-step convention
  // (early-season fitted axes): a step from [1, 2, 5, 10] x 10^k chosen above
  // the even-division step, so ticks are 0, 10, 20, ... instead of 0, 9, 19...
  // The domain top is the next step multiple, so every plotted value fits.
  const desired = maxPoints / 5;
  const magnitude = 10 ** Math.floor(Math.log10(desired));
  const step = Math.max(
    1,
    [1, 2, 5, 10]
      .map((value) => value * magnitude)
      .find((value) => value >= desired),
  );
  const domainMax = Math.ceil(maxPoints / step) * step;
  return {
    x: (m) =>
      CHART_BOUNDS.left +
      24 +
      ((m - 1) / 37) * (CHART_BOUNDS.right - CHART_BOUNDS.left - 48),
    y: (points) =>
      CHART_BOUNDS.bottom -
      (points / domainMax) * (CHART_BOUNDS.bottom - CHART_BOUNDS.top),
    maxPoints,
    domainMax,
    step,
  };
}

function runsOf(rows, predicate) {
  const runs = [];
  let current = null;
  for (const row of rows) {
    if (!predicate(row)) {
      if (current) {
        runs.push(current);
        current = null;
      }
      continue;
    }
    if (!current) current = [];
    current.push(row);
  }
  if (current) runs.push(current);
  return runs;
}

function stepPath(run, x, y, value) {
  let d = `M${x(run[0].m)},${y(value(run[0]))}`;
  for (let index = 1; index < run.length; index++)
    d += `H${x(run[index].m)}V${y(value(run[index]))}`;
  return d;
}

function bandPath(run, x, y, edge, baseY) {
  const first = run[0].m;
  const last = run[run.length - 1].m;
  let d = `M${x(first)},${baseY}L${x(first)},${y(edge(run[0]))}`;
  for (let index = 1; index < run.length; index++)
    d += `H${x(run[index].m)}V${y(edge(run[index]))}`;
  return d + `L${x(last)},${baseY}Z`;
}

function gapBandPath(run, x, y) {
  const first = run[0].m;
  const last = run[run.length - 1].m;
  let d = `M${x(first)},${y(run[0].upper.value)}`;
  for (let index = 1; index < run.length; index++)
    d += `H${x(run[index].m)}V${y(run[index].upper.value)}`;
  d += `L${x(last)},${y(run[run.length - 1].lower.value)}`;
  for (let index = run.length - 2; index >= 0; index--)
    d += `H${x(run[index].m)}V${y(run[index].lower.value)}`;
  return d + "Z";
}

function determinantText(boundary) {
  const shown = boundary.determinants
    .slice(0, 3)
    .map((entry) => `${entry.team} ${label(entry.year)}`);
  if (boundary.determinants.length > 3)
    shown.push(t("{count} more", { count: number(boundary.determinants.length - 3) }));
  return shown.join(", ");
}

function boundaryTip(row, side) {
  const boundary = row[side];
  return t(
    "{matches} matches · {side} boundary {value} points · extreme total {raw} ({determinants}) · {eligible} historical observations",
    {
      matches: number(row.m),
      side: t(side === "lower" ? "Lower" : "Upper"),
      value: number(boundary.value),
      raw: number(boundary.raw),
      determinants: determinantText(boundary),
      eligible: number(row.eligible),
    },
  );
}

function teamTip(team, m, points, row) {
  const region = row ? classifyPoints(points, row) : "empty-sample";
  return t("{team} · {matches} matches: {points} points — {region}", {
    team,
    matches: number(m),
    points: number(points),
    region: t(REGION_DESCRIPTIONS[region] || region),
  });
}

function renderChart(inputs, result) {
  const rows = result.boundaries.rows;
  const trajectory = result.trajectory;
  const { x, y, domainMax, step } = chartScales(rows, trajectory);
  let svg = "";
  for (let tick = 0; tick <= domainMax + step / 100; tick += step) {
    svg += `<line x1="${CHART_BOUNDS.left}" x2="${CHART_BOUNDS.right}" y1="${y(tick)}" y2="${y(tick)}" class="chart-grid"/><text x="${CHART_BOUNDS.left - 14}" y="${y(tick) + 4}" font-size="14" text-anchor="end">${number(tick)}</text>`;
  }
  for (const tick of MATCH_TICKS)
    svg += `<text x="${x(tick)}" y="${CHART_BOUNDS.bottom + 25}" text-anchor="middle" font-size="14">${number(tick)}</text>`;
  svg += `<text x="${(CHART_BOUNDS.left + CHART_BOUNDS.right) / 2}" y="${CHART_BOUNDS.bottom + 58}" text-anchor="middle" font-size="14">${t("Matches played")}</text><text x="${CHART_BOUNDS.left}" y="16" font-size="13">${t("Cumulative points")}</text>`;
  const showLower = $("show-lower").checked;
  const showUpper = $("show-upper").checked;
  // Boundaries below 0 are mathematically valid (L = -1) but outside the
  // visible plotting range: they are clipped from the drawing entirely rather
  // than drawn at 0, so the chart never suggests a boundary of 0.
  const lowerRuns = runsOf(
    rows,
    (row) => row.lower !== null && row.lower.value >= 0,
  );
  const upperRuns = runsOf(rows, (row) => row.upper !== null);
  const gapRuns = runsOf(
    rows,
    (row) =>
      row.lower !== null &&
      row.upper !== null &&
      row.lower.value >= row.upper.value,
  );
  if (showLower)
    for (const run of lowerRuns)
      svg += `<path class="boundary-shade lower" d="${bandPath(run, x, y, (row) => Math.min(row.lower.value, row.upper ? row.upper.value : row.lower.value), y(0))}" aria-hidden="true"/>`;
  if (showUpper)
    for (const run of upperRuns)
      svg += `<path class="boundary-shade upper" d="${bandPath(run, x, y, (row) => Math.max(row.upper.value, row.lower ? row.lower.value : row.upper.value), y(domainMax))}" aria-hidden="true"/>`;
  for (const run of gapRuns)
    svg += `<path class="boundary-shade gap" d="${gapBandPath(run, x, y)}" aria-hidden="true"/>`;
  if (showLower)
    for (const run of lowerRuns) {
      svg += `<path class="boundary-line lower" d="${stepPath(run, x, y, (row) => row.lower.value)}" aria-hidden="true"/>`;
      for (const row of run)
        svg += `<circle cx="${x(row.m)}" cy="${y(row.lower.value)}" r="3" class="boundary-marker lower" data-m="${row.m}" data-side="lower" data-value="${row.lower.value}" data-tip="${escapeHTML(boundaryTip(row, "lower"))}"/>`;
    }
  if (showUpper)
    for (const run of upperRuns) {
      svg += `<path class="boundary-line upper" d="${stepPath(run, x, y, (row) => row.upper.value)}" aria-hidden="true"/>`;
      for (const row of run)
        svg += `<circle cx="${x(row.m)}" cy="${y(row.upper.value)}" r="3" class="boundary-marker upper" data-m="${row.m}" data-side="upper" data-value="${row.upper.value}" data-tip="${escapeHTML(boundaryTip(row, "upper"))}"/>`;
    }
  const played = trajectory.played;
  if (played >= 2)
    svg += `<path class="focus-line" d="${trajectory.points.map((points, index) => `${index ? "L" : "M"}${x(index + 1)},${y(points)}`).join("")}" aria-hidden="true"/>`;
  for (let m = 1; m <= played; m++) {
    const row = rows[m - 1] || null;
    const points = trajectory.points[m - 1];
    svg += `<circle cx="${x(m)}" cy="${y(points)}" r="4" class="focus-marker" data-m="${m}" data-value="${points}" data-tip="${escapeHTML(teamTip(inputs.team, m, points, row))}"/>`;
  }
  $("chart").innerHTML = svg;
  wireTips($("chart"));
  $("legend-team").hidden = false;
  $("legend-lower").hidden = !showLower || !lowerRuns.length;
  $("legend-upper").hidden = !showUpper || !upperRuns.length;
}

function samplePeriod(result) {
  const years = [...new Set(result.sample.map((entry) => entry.year))].sort(
    (a, b) => a - b,
  );
  return years.length
    ? `${label(years[0])} – ${label(years[years.length - 1])}`
    : "—";
}

function statusLine(inputs, result) {
  return t(
    "{season} · {team} · {objective} · Reference: {seasons} eligible seasons ({period}), {observations} team-season observations",
    {
      season: label(inputs.year),
      team: inputs.team,
      objective: objectiveLabel(inputs.objective, inputs.customK),
      seasons: number(result.boundaries.seasonCount),
      period: samplePeriod(result),
      observations: number(result.boundaries.sampleSize),
    },
  );
}

function interpretation(inputs, result, summary) {
  const objectiveName = objectiveLabel(inputs.objective, inputs.customK);
  const sample = t(
    "{seasons} seasons, {observations} team-season observations",
    {
      seasons: number(result.boundaries.seasonCount),
      observations: number(result.boundaries.sampleSize),
    },
  );
  const params = {
    team: inputs.team,
    season: label(inputs.year),
    objective: objectiveName,
    matches: number(summary.matches),
    points: number(summary.points),
    sample,
  };
  switch (summary.region) {
    case "empty-sample":
      return t(
        "No eligible completed historical season precedes {season}, so no historical boundary exists for {team}.",
        params,
      );
    case "no-boundaries":
      return t(
        "No historical observation with at least {matches} matches is available in the reference sample ({sample}).",
        params,
      );
    case "below-lower":
      return t(
        "In the reference sample ({sample}), no team has ever achieved {objective} with {points} or fewer points after {matches} matches. {team} is at or below the historical lower boundary.",
        params,
      );
    case "above-upper":
      return t(
        "In the reference sample ({sample}), every team with at least {points} points after {matches} matches achieved {objective}. {team} is at or above the historical upper boundary.",
        params,
      );
    case "gap":
      return t(
        "{team}'s {points} points after {matches} matches lie in a gap between historical successes and failures: in the reference sample ({sample}) no team achieved {objective} with at most {points} points, and no team with at least {points} points failed to achieve it.",
        params,
      );
    case "between":
      return t(
        "{points} points after {matches} matches has both historical precedents: in the reference sample ({sample}) some team achieved {objective} with at most {points} points, and some team with at least {points} points did not.",
        params,
      );
    case "lower-only":
      return t(
        "In the reference sample ({sample}) no team with at least {matches} matches failed to achieve {objective}, so only the lower boundary is defined and {team} is above it.",
        params,
      );
    case "upper-only":
      return t(
        "In the reference sample ({sample}) no team with at least {matches} matches achieved {objective}, so only the upper boundary is defined and {team} is below it.",
        params,
      );
    default:
      return "";
  }
}

function renderSummary(inputs, result) {
  const rows = result.boundaries.rows;
  const played = result.trajectory.played;
  const points = result.trajectory.points[played - 1];
  const row = rows[played - 1] || null;
  const region = row ? classifyPoints(points, row) : "empty-sample";
  const value = (entry) =>
    entry === null || entry === undefined ? "—" : number(entry);
  const summary = {
    matches: played,
    points,
    lower: row && row.lower ? row.lower.value : null,
    upper: row && row.upper ? row.upper.value : null,
    lowerGap: row && row.lower ? points - row.lower.value : null,
    upperGap: row && row.upper ? row.upper.value - points : null,
    seasons: result.boundaries.seasonCount,
    observations: row ? row.eligible : 0,
    region,
  };
  lastSummary = summary;
  $("summary-rows").innerHTML = [
    ["Matches played", number(summary.matches)],
    ["Cumulative points", number(summary.points)],
    ["Historical lower boundary", value(summary.lower)],
    ["Historical upper boundary", value(summary.upper)],
    ["Points minus lower boundary", value(summary.lowerGap)],
    ["Upper boundary minus points", value(summary.upperGap)],
    ["Eligible historical seasons", number(summary.seasons)],
    ["Eligible team-season observations", number(summary.observations)],
  ]
    .map(
      ([measure, entry]) =>
        `<tr><td>${t(measure)}</td><td>${entry}</td></tr>`,
    )
    .join("");
  $("summary-interpretation").textContent = interpretation(
    inputs,
    result,
    summary,
  );
}

function exportBoundaries() {
  if (!lastBoundaries) return;
  const { inputs, windowSeasons, result } = lastBoundaries;
  const determinants = (boundary) =>
    boundary
      ? boundary.determinants
          .map((entry) => `${entry.team} ${label(entry.year)}`)
          .join("; ")
      : "";
  const rows = [
    [
      "focus_season",
      "team",
      "objective",
      "custom_k",
      "window_seasons",
      "matches",
      "focus_points",
      "lower_boundary",
      "lower_raw",
      "lower_determinants",
      "upper_boundary",
      "upper_raw",
      "upper_determinants",
      "eligible_observations",
      "successes",
      "failures",
      "focus_region",
    ],
  ];
  for (const row of result.boundaries.rows) {
    const points = result.trajectory.points[row.m - 1];
    rows.push([
      label(inputs.year),
      inputs.team,
      inputs.objective,
      inputs.customK ?? "",
      windowSeasons,
      row.m,
      points ?? "",
      row.lower ? row.lower.value : "",
      row.lower ? row.lower.raw : "",
      determinants(row.lower),
      row.upper ? row.upper.value : "",
      row.upper ? row.upper.raw : "",
      determinants(row.upper),
      row.eligible,
      row.successes,
      row.failures,
      // A match the focus team has not played has no observed points total:
      // focus_points and focus_region stay empty (no region is assigned to an
      // unobserved total), while boundaries, determinants and sample counts
      // are exported normally.
      points === undefined ? "" : classifyPoints(points, row),
    ]);
  }
  downloadCSV(rows, "serie-a-historical-boundaries.csv");
}

function draw() {
  const inputs = selectedInputs();
  $("custom-k-label").hidden = inputs.objective !== "custom";
  $("boundaries-controls").classList.toggle("with-k", inputs.objective === "custom");
  const missing = missingSelections(inputs);
  if (missing.length) {
    showEmptyState(missing);
    return;
  }
  let result;
  try {
    result = historicalBoundaries(
      DATA.seasons,
      inputs.year,
      inputs.objective,
      inputs.customK,
      rollingWindowStart(inputs.year, inputs.windowSeasons),
    );
    result.trajectory = focusTrajectory(focusSeason(), inputs.team);
  } catch {
    showError(
      t("The analysis could not be calculated for these settings. Try another selection."),
    );
    return;
  }
  if (!result.trajectory) {
    showError(t("The selected team does not play in the selected season."));
    return;
  }
  $("boundaries-error").hidden = true;
  const emptySample = result.boundaries.sampleSize === 0;
  $("boundaries-empty").hidden = !emptySample;
  if (emptySample)
    $("boundaries-empty").textContent = t(
      "No eligible completed historical season precedes {season}, so no historical boundary can be drawn. The team's cumulative points are shown without boundaries.",
      { season: label(inputs.year) },
    );
  lastBoundaries = { inputs, windowSeasons: inputs.windowSeasons, result };
  renderChart(inputs, result);
  renderSummary(inputs, result);
  $("status").textContent = statusLine(inputs, result);
  $("export").disabled = false;
}

for (const id of [
  "season",
  "team",
  "objective",
  "k",
  "window",
  "show-lower",
  "show-upper",
])
  $(id).addEventListener("change", () => {
    if (id === "season") populateDependentControls($("team").value);
    draw();
    trackFilter("boundaries");
  });
$("export").onclick = exportBoundaries;
populateControls();
draw();
$("refresh").onclick = refresh;
updateFeedStatus();
refresh();
setInterval(refresh, 3600000);
