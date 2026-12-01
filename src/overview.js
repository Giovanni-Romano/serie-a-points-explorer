function showError() {
  $("chart-error").textContent =
    "This plot cannot be computed because one or more input values are invalid. Check the Matches (M), Positions, target season, historical cohort and league-size inputs, then try again.";
  $("chart-error").hidden = false;
  $("chart").style.display = "none";
  $("results-title").textContent = "";
}

function parsePositions(text) {
  const positions = new Set();
  if (!text.trim()) return positions;
  for (const token of text.split(",")) {
    const match = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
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

function calculateOverview(matches, year, selectedPositions) {
  const season = DATA.seasons.find((season) => season.y === year);
  const standings = season && buildTable(season, matches);
  if (!standings) return null;
  const positions = selectedPositions.size
    ? [...selectedPositions].sort((a, b) => a - b)
    : Array.from({ length: standings.length }, (_, index) => index + 1);
  const keep = (club) => positions.includes(club.pos);
  const target = standings
    .map((club, index) => ({
      pos: index + 1,
      name: club.name,
      p: club.p,
      year,
    }))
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
    const historicalTable = buildTable(historicalSeason, matches);
    if (!historicalTable) continue;
    historicalTable.forEach((club, index) => {
      const point = {
        pos: index + 1,
        name: club.name,
        p: club.p,
        year: historicalSeason.y,
      };
      if (keep(point)) historical.push(point);
    });
  }
  if (!historical.length && !target.length) return null;
  return { positions, target, historical };
}

function calculatePercentages(positions, target, historical) {
  return positions.map((p) => {
    let targetPoints = (target.find((d) => d.pos === p) || {}).p,
      positionHistory = historical.filter((d) => d.pos === p),
      n = positionHistory.length,
      greaterCount = positionHistory.filter((d) => d.p > targetPoints).length,
      equalCount = positionHistory.filter((d) => d.p === targetPoints).length,
      lessCount = positionHistory.filter((d) => d.p < targetPoints).length;
    return Number.isFinite(targetPoints) && n
      ? [greaterCount / n, equalCount / n, lessCount / n]
      : [null, null, null];
  });
}

function renderPercentageTable(
  positions,
  target,
  historical,
  x,
  plotLeft,
  plotRight,
) {
  let svg = "";
  let positionX = positions.map((p) => x(p)),
    infinity = 1 / 0,
    cellWidth = 56,
    cellBounds = positions.map((p, j) => {
      let leftDistance = j ? positionX[j] - positionX[j - 1] : infinity,
        rightDistance =
          j === positions.length - 1
            ? infinity
            : positionX[j + 1] - positionX[j],
        half = Math.max(
          0,
          Math.min(cellWidth / 2, leftDistance / 2, rightDistance / 2),
        );
      return [positionX[j] - half, positionX[j] + half];
    }),
    percentages = calculatePercentages(positions, target, historical),
    tableLeft = 16,
    tableTop = 628,
    rowHeight = 25,
    tableRight = cellBounds[positions.length - 1][1],
    mixColor = (p, t) =>
      p > 50
        ? "rgb(255,255,255)"
        : "rgb(" +
          [0, 1, 2]
            .map((k) => Math.round(t[k] + ((255 - t[k]) * p) / 50))
            .join(",") +
          ")";
  for (let r = 0; r < 3; r++) {
    for (let j = 0; j < positions.length; j++) {
      let v = percentages[j][r],
        percent = v === null ? -1 : Math.round(v * 100),
        background =
          r === 1 || v === null
            ? "#ffffff"
            : r === 0
              ? mixColor(percent, [192, 57, 43])
              : mixColor(percent, [41, 128, 185]);
      svg += `<rect x="${cellBounds[j][0]}" y="${tableTop + r * rowHeight}" width="${cellBounds[j][1] - cellBounds[j][0]}" height="${rowHeight}" fill="${background}"/>`;
    }
  }
  svg += `<rect x="${tableLeft}" y="${tableTop}" width="${tableRight - tableLeft}" height="${3 * rowHeight}" fill="none" stroke="#999"/>`;
  svg += `<line x1="${tableLeft}" x2="${tableRight}" y1="${tableTop + rowHeight}" y2="${tableTop + rowHeight}" stroke="#999"/><line x1="${tableLeft}" x2="${tableRight}" y1="${tableTop + 2 * rowHeight}" y2="${tableTop + 2 * rowHeight}" stroke="#999"/>`;
  for (let j = 0; j < positions.length; j++)
    svg += `<line x1="${cellBounds[j][0]}" x2="${cellBounds[j][0]}" y1="${tableTop}" y2="${tableTop + 3 * rowHeight}" stroke="#999"/><line x1="${cellBounds[j][1]}" x2="${cellBounds[j][1]}" y1="${tableTop}" y2="${tableTop + 3 * rowHeight}" stroke="#999"/>`;
  for (let r = 0; r < 3; r++) {
    svg += `<text x="${(tableLeft + cellBounds[0][0]) / 2}" y="${tableTop + r * rowHeight + 17}" font-size="13" text-anchor="middle" fill="#183329">${[">", "=", "<"][r]}</text>`;
    for (let j = 0; j < positions.length; j++) {
      let v = percentages[j][r],
        percent = v === null ? -1 : Math.round(v * 100);
      svg += `<text x="${positionX[j]}" y="${tableTop + r * rowHeight + 17}" font-size="12" text-anchor="middle" fill="#183329">${v === null ? "–" : percent + "%"}</text>`;
    }
  }
  svg += `<text x="${(plotLeft + plotRight) / 2}" y="724" font-size="12" text-anchor="middle" fill="#52645b">% of historical seasons at this position with more, equal or fewer points than the target season's team</text>`;
  return svg;
}

function renderOverview({ positions, target, historical }, matches) {
  const minPosition = positions[0],
    maxPosition = positions.at(-1),
    m = matches;
  let allPoints = historical.map((d) => d.p).concat(target.map((d) => d.p)),
    minPoints = Math.max(-1, Math.min(...allPoints) - 4),
    maxPoints = Math.max(...allPoints) + 1,
    plotLeft = 66,
    plotRight = 970,
    plotTop = 45,
    plotBottom = 560,
    horizontalPadding = 40,
    round = Math.round,
    x = (v) =>
      minPosition === maxPosition
        ? round((plotLeft + plotRight) / 2)
        : round(
            plotLeft +
              horizontalPadding +
              ((v - (minPosition - 0.35)) / (maxPosition - minPosition + 0.7)) *
                (plotRight -
                  horizontalPadding -
                  (plotLeft + horizontalPadding)),
          ),
    y = (v) =>
      round(
        plotBottom -
          ((v - minPoints) / (maxPoints - minPoints)) * (plotBottom - plotTop),
      ),
    svg = "";
  let span = maxPoints - minPoints,
    gridStep = span <= 8 ? 1 : 2,
    labelStep = span <= 8 ? 1 : span <= 16 ? 2 : 4;
  for (
    let v = Math.ceil(minPoints / gridStep) * gridStep;
    v <= maxPoints;
    v += gridStep
  ) {
    let gridY = y(v);
    svg +=
      `<line x1="${plotLeft}" x2="${plotRight}" y1="${gridY}" y2="${gridY}" stroke="#e6e8e6"/>` +
      (v % labelStep === 0
        ? `<text x="${plotLeft - 20}" y="${gridY + 4}" font-size="13" text-anchor="end">${v}</text>`
        : "");
  }
  for (let p of positions) {
    let gridX = x(p);
    svg += `<line x1="${gridX}" x2="${gridX}" y1="${plotBottom}" y2="${plotBottom + 6}" stroke="#999"/><text x="${gridX}" y="${plotBottom + 20}" font-size="11" text-anchor="middle">${p}</text>`;
  }
  svg += `<line x1="${plotLeft}" x2="${plotRight}" y1="${plotBottom}" y2="${plotBottom}" stroke="#183329"/>`;
  svg += `<text x="${(plotLeft + plotRight) / 2}" y="${plotBottom + 42}" font-size="14" text-anchor="middle">League position</text><text x="16" y="${(plotTop + plotBottom) / 2}" font-size="14" text-anchor="middle" transform="rotate(-90 16 ${(plotTop + plotBottom) / 2})">Points after ${m} matches</text>`;
  let separators = [minPosition - 0.5];
  for (let j = 0; j < positions.length - 1; j++)
    separators.push((positions[j] + positions[j + 1]) / 2);
  separators.push(maxPosition + 0.5);
  for (let v of separators) {
    let separatorX = x(v);
    svg += `<line x1="${separatorX}" x2="${separatorX}" y1="${plotTop}" y2="${plotBottom}" stroke="#183329" stroke-opacity="0.25" stroke-dasharray="4 5"/>`;
  }
  let pixelsPerPosition =
      (plotRight - horizontalPadding - (plotLeft + horizontalPadding)) /
      (maxPosition - minPosition + 0.7),
    pointGroups = new Map(),
    positionCounts = new Map();
  for (let d of historical) {
    let k = d.pos + "|" + d.p,
      q = pointGroups.get(k) || [];
    q.push(d);
    pointGroups.set(k, q);
    positionCounts.set(d.pos, (positionCounts.get(d.pos) || 0) + 1);
  }
  for (let q of pointGroups.values()) q.sort((a, b) => a.year - b.year);
  let jitteredX = new Map();
  for (let q of pointGroups.values()) {
    let pos = +q[0].pos,
      k = q.length,
      r = k / (positionCounts.get(pos) || 1),
      h = r > 0.95 ? 0.45 : 0.5,
      w = 2 * h * r;
    q.forEach((d, i) => {
      let jitteredPosition = pos - h * r + (w * (i + 1)) / (k + 1);
      jitteredX.set(d, x(pos) + (jitteredPosition - pos) * pixelsPerPosition);
    });
  }
  for (let d of historical)
    svg += `<circle cx="${jitteredX.get(d)}" cy="${y(d.p)}" r="5" fill="#237c60" fill-opacity="0.22" stroke="#237c60" stroke-opacity="0.22" data-tip="${escapeHTML(d.name)} (${label(d.year)}; ${d.p} points)"></circle>`;
  for (let d of target)
    svg += `<circle cx="${x(d.pos)}" cy="${y(d.p)}" r="6" fill="#c0392b" stroke="#7f1d1a" stroke-width="1" data-tip="${escapeHTML(d.name)} (${label(d.year)}; ${d.p} points)"></circle>`;
  svg += renderPercentageTable(
    positions,
    target,
    historical,
    x,
    plotLeft,
    plotRight,
  );
  $("chart").innerHTML = svg;
  wireTips($("chart"));
  $("chart").style.display = "";
  $("chart-error").hidden = true;
}

function draw() {
  $("chart").innerHTML = "";
  const matches = Number($("m").value),
    year = Number($("season").value);
  if (!Number.isInteger(matches) || matches < 1 || matches > 42) {
    showError();
    return;
  }
  let selectedPositions;
  try {
    selectedPositions = parsePositions($("pos").value);
  } catch (error) {
    showError();
    return;
  }
  const model = calculateOverview(matches, year, selectedPositions);
  if (!model) {
    showError();
    return;
  }
  renderOverview(model, matches);
  $("results-title").textContent =
    `Points by league position after ${matches} matches — ${label(year)} in red`;
}

for (const id of ["m", "pos", "season", "era", "size"]) {
  $(id).addEventListener("input", () => {
    draw();
    try {
      window.umami?.track("filter", {
        tool: "overview",
        m: $("m").value,
        pos: $("pos").value,
        season: $("season").value,
        era: $("era").value,
        size: $("size").value,
      });
    } catch (error) {
      /* Analytics must not interrupt the tool. */
    }
  });
}
initializePage();
