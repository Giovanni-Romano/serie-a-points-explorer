function renderDataPage() {
  const current = DATA.seasons.find((season) => season.y === CURRENT_YEAR);
  $("archive-seasons").textContent = number(DATA.seasons.length);
  $("archive-matches").textContent = number(
    DATA.seasons.reduce((total, season) => total + season.matches.length, 0),
  );
  $("archive-latest").textContent = current.matches.at(-1)?.[0] || "—";
  $("snapshot-coverage").textContent = coverage(current);
  updateCoverage();
  $("excluded").innerHTML =
    "<ul>" +
    DATA.excluded
      .map(
        (season) =>
          `<li><strong>${label(season.year)}</strong> — ${season.reasons.map((reason) => escapeHTML(t(reason))).join("; ")}</li>`,
      )
      .join("") +
    "</ul>";
}
function draw() {
  renderDataPage();
}
renderDataPage();
$("refresh").onclick = refresh;
updateFeedStatus();
refresh();
setInterval(refresh, 3600000);
