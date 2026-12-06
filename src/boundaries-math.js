// Statistical engine for the historical boundaries analysis ("Soglie storiche").
// Pure calculations only: no DOM, no data fetching, no translations. The page
// (src/boundaries.js, Milestone 2) presents these results. Validated by
// tests/boundaries.test.cjs with synthetic fixtures and an independent direct
// recomputation over the embedded archive. Spec: PLAN-historical-boundaries.md.

const THREE_POINT_ERA_START = 1994; // Serie A adopted 3-1-0 scoring in 1994-95.
const ELIGIBLE_TEAMS = 20;
const ELIGIBLE_MATCHES = 38;

// Objectives are cumulative league-position targets in the reconstructed
// on-field standings, not historical European qualification outcomes.
const OBJECTIVE_THRESHOLDS = {
  championship: 1,
  "top-4": 4,
  "top-5": 5,
  "top-6": 6,
  "avoid-relegation": 17,
};

function matchPoints(goalsFor, goalsAgainst) {
  return goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
}

function isThreePointSeason(year) {
  return year >= THREE_POINT_ERA_START;
}

// Complete balanced double round-robin: n(n-1) matches in total, exactly
// 2(n-1) played by every club, and every ordered pairing hosts exactly once —
// each pair of distinct clubs meets exactly twice, once at each club's ground.
// In-progress seasons (current focus season) fail this check on purpose: they
// are eligible as focus seasons but never as reference seasons.
function isCompleteRoundRobin(season) {
  const clubCount = season.teams.length;
  if (season.matches.length !== clubCount * (clubCount - 1)) return false;
  const played = new Array(clubCount).fill(0);
  const fixtures = new Map(); // "home-away" -> number of meetings
  for (const [, home, away] of season.matches) {
    played[home]++;
    played[away]++;
    const key = home + "-" + away;
    fixtures.set(key, (fixtures.get(key) || 0) + 1);
  }
  if (!played.every((count) => count === 2 * (clubCount - 1))) return false;
  // Every unordered pair meets exactly twice, once at each home ground: each
  // of the clubCount*(clubCount-1) ordered pairings appears exactly once.
  if (fixtures.size !== clubCount * (clubCount - 1)) return false;
  for (const meetings of fixtures.values())
    if (meetings !== 1) return false;
  return true;
}

function isEligibleSeason(season) {
  return season.teams.length === ELIGIBLE_TEAMS && isThreePointSeason(season.y);
}

function isEligibleReferenceSeason(season) {
  return isEligibleSeason(season) && isCompleteRoundRobin(season);
}

function eligibleFocusSeasons(seasons) {
  return seasons.filter(isEligibleSeason);
}

// Final reconstructed standings. The ordering mirrors buildTable in
// src/common.js (points, goal difference, goals scored, then name); a test
// asserts parity between the two implementations so they cannot drift.
// Deductions, official title awards and official head-to-head tie-breaks are
// not reconstructed, consistently with the whole Observatory.
function finalStandings(season) {
  const totals = season.teams.map((name) => ({
    name,
    w: 0,
    d: 0,
    l: 0,
    gf: 0,
    ga: 0,
  }));
  for (const [, home, away, homeGoals, awayGoals] of season.matches) {
    const homeClub = totals[home];
    const awayClub = totals[away];
    homeClub.gf += homeGoals;
    homeClub.ga += awayGoals;
    awayClub.gf += awayGoals;
    awayClub.ga += homeGoals;
    if (homeGoals > awayGoals) {
      homeClub.w++;
      awayClub.l++;
    } else if (homeGoals === awayGoals) {
      homeClub.d++;
      awayClub.d++;
    } else {
      awayClub.w++;
      homeClub.l++;
    }
  }
  return totals
    .map((club) => ({ ...club, p: 3 * club.w + club.d }))
    .sort(
      (a, b) =>
        b.p - a.p ||
        b.gf - b.ga - (a.gf - a.ga) ||
        b.gf - a.gf ||
        a.name.localeCompare(b.name),
    )
    .map((club, index) => ({ ...club, pos: index + 1 }));
}

function objectiveThreshold(objective, customK = null) {
  if (objective === "custom") {
    if (!Number.isInteger(customK) || customK < 1)
      throw Error("Custom top-k requires an integer k of at least 1");
    return customK;
  }
  if (!Object.hasOwn(OBJECTIVE_THRESHOLDS, objective))
    throw Error("Unknown season objective");
  return OBJECTIVE_THRESHOLDS[objective];
}

// One observation per club-season: points actually played so far, the final
// reconstructed rank and whether the season objective was achieved.
function seasonObservations(season, threshold) {
  const standings = finalStandings(season);
  const rankByName = new Map(standings.map((club) => [club.name, club.pos]));
  return seasonTrajectories(season).map((entry) => ({
    year: season.y,
    team: entry.team,
    played: entry.played,
    trajectory: entry.trajectory,
    finalRank: rankByName.get(entry.team),
    success: rankByName.get(entry.team) <= threshold,
  }));
}

// Eligible completed seasons strictly before the focus season, optionally from
// eraStart onward (historical-period filter), as one flat observation list.
// The focus season and any non-eligible or incomplete season never contribute.
function buildReferenceSample(
  seasons,
  focusYear,
  objective,
  customK = null,
  eraStart = 0,
) {
  const threshold = objectiveThreshold(objective, customK);
  const sample = [];
  for (const season of seasons) {
    if (
      season.y >= focusYear ||
      season.y < eraStart ||
      !isEligibleReferenceSeason(season)
    )
      continue;
    sample.push(...seasonObservations(season, threshold));
  }
  return sample;
}

// Per-m boundaries over the reference sample. L(m) = lowest successful
// cumulative total minus one; U(m) = highest failed total plus one. Ties at an
// extreme are all preserved in `determinants`. Undefined boundaries are null,
// never zero. `unattainable` flags boundary values outside the attainable
// cumulative range (L < 0, or U > 3m).
function computeBoundaries(observations) {
  const maxPlayed = observations.reduce(
    (max, observation) => Math.max(max, observation.played),
    0,
  );
  const rows = [];
  for (let m = 1; m <= maxPlayed; m++) {
    let successes = 0;
    let failures = 0;
    let minSuccess = Infinity;
    let maxFailure = -Infinity;
    const lowerDeterminants = [];
    const upperDeterminants = [];
    for (const observation of observations) {
      if (observation.played < m) continue;
      const points = observation.trajectory[m - 1];
      if (observation.success) {
        successes++;
        if (points < minSuccess) {
          minSuccess = points;
          lowerDeterminants.length = 0;
        }
        if (points === minSuccess)
          lowerDeterminants.push({
            team: observation.team,
            year: observation.year,
            points,
          });
      } else {
        failures++;
        if (points > maxFailure) {
          maxFailure = points;
          upperDeterminants.length = 0;
        }
        if (points === maxFailure)
          upperDeterminants.push({
            team: observation.team,
            year: observation.year,
            points,
          });
      }
    }
    const byYearThenTeam = (a, b) =>
      a.year - b.year || a.team.localeCompare(b.team);
    rows.push({
      m,
      eligible: successes + failures,
      successes,
      failures,
      lower: successes
        ? {
            value: minSuccess - 1,
            raw: minSuccess,
            determinants: lowerDeterminants.sort(byYearThenTeam),
            unattainable: minSuccess - 1 < 0,
          }
        : null,
      upper: failures
        ? {
            value: maxFailure + 1,
            raw: maxFailure,
            determinants: upperDeterminants.sort(byYearThenTeam),
            unattainable: maxFailure + 1 > 3 * m,
          }
        : null,
    });
  }
  return {
    maxPlayed,
    sampleSize: observations.length,
    seasonCount: new Set(observations.map((observation) => observation.year))
      .size,
    rows,
  };
}

// Classification of a points total at one m. Equality with a boundary belongs
// to that boundary's region. If both conditions hold (possible when
// L(m) >= U(m), i.e. a gap between historical failures and successes), the
// result is "gap" rather than a contradictory or prioritized interpretation.
// "between" requires both boundaries to be defined: with undefined boundaries
// the result is "lower-only", "upper-only" or "no-boundaries" so the interface
// never suggests that a total lies between two boundaries that do not both
// exist.
function classifyPoints(points, boundaryRow) {
  const lowerApplies =
    boundaryRow.lower !== null && points <= boundaryRow.lower.value;
  const upperApplies =
    boundaryRow.upper !== null && points >= boundaryRow.upper.value;
  if (lowerApplies && upperApplies) return "gap";
  if (lowerApplies) return "below-lower";
  if (upperApplies) return "above-upper";
  if (boundaryRow.lower === null && boundaryRow.upper === null)
    return "no-boundaries";
  if (boundaryRow.lower === null) return "upper-only";
  if (boundaryRow.upper === null) return "lower-only";
  return "between";
}

// Rolling historical window relative to the season in focus: a window of w
// seasons covers starting years focusYear - w .. focusYear - 1. Pass the
// result as eraStart to buildReferenceSample; the intersection with available
// eligible seasons is applied there, and missing seasons are never compensated
// by extending the window backwards.
function rollingWindowStart(focusYear, windowSeasons) {
  if (!Number.isInteger(windowSeasons) || windowSeasons < 0)
    throw Error("Historical window requires a whole number of seasons");
  return windowSeasons === 0 ? 0 : focusYear - windowSeasons;
}

function focusTrajectory(season, team) {
  const clubIndex = season.teams.indexOf(team);
  if (clubIndex < 0) return null;
  const entry = seasonTrajectories(season)[clubIndex];
  return { team, played: entry.played, points: entry.trajectory };
}

function historicalBoundaries(
  seasons,
  focusYear,
  objective,
  customK = null,
  eraStart = 0,
) {
  const sample = buildReferenceSample(
    seasons,
    focusYear,
    objective,
    customK,
    eraStart,
  );
  return { sample, boundaries: computeBoundaries(sample) };
}

// Cumulative points after each match actually played, in date order. The
// caller guarantees season.matches is sorted by date, as in the embedded data.
function seasonTrajectories(season) {
  const perClub = season.teams.map(() => []);
  for (const [, home, away, homeGoals, awayGoals] of season.matches) {
    perClub[home].push(matchPoints(homeGoals, awayGoals));
    perClub[away].push(matchPoints(awayGoals, homeGoals));
  }
  return perClub.map((perMatch, clubIndex) => {
    let total = 0;
    return {
      team: season.teams[clubIndex],
      played: perMatch.length,
      trajectory: perMatch.map((value) => (total += value)),
    };
  });
}
