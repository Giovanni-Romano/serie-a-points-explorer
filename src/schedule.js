// Regularized Bradley–Terry–Davidson outcomes model. See docs/schedule-adjustment.md.
// A unit quadratic penalty is a N(0, 1) prior on each log-strength,
// the home effect and the log draw parameter. It is fixed, not cohort-fitted.
const SCHEDULE_MODEL = "Davidson MAP";
const SCHEDULE_PENALTY = 1;
const scheduleCache = new WeakMap();

function davidsonProbabilities(difference, logDraw) {
  const logits = [difference / 2, logDraw, -difference / 2];
  const maximum = Math.max(...logits);
  const weights = logits.map((value) => Math.exp(value - maximum));
  const total = weights.reduce((sum, value) => sum + value, 0);
  return weights.map((value) => value / total); // win, draw, loss (first team's perspective)
}

function davidsonObjective(
  parameters,
  clubCount,
  matches,
  penalty = SCHEDULE_PENALTY,
  derivatives = true,
) {
  const size = clubCount + 2,
    homeIndex = clubCount,
    drawIndex = clubCount + 1;
  let loss = 0;
  const gradient = derivatives
    ? parameters.map((value) => penalty * value)
    : null;
  const hessian = derivatives
    ? Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, column) =>
          row === column ? penalty : 0,
        ),
      )
    : null;
  for (const value of parameters) loss += (penalty * value * value) / 2;
  for (const [, home, away, homeGoals, awayGoals] of matches) {
    const difference =
      parameters[home] - parameters[away] + parameters[homeIndex];
    const logDraw = parameters[drawIndex];
    const logits = [difference / 2, logDraw, -difference / 2];
    const maximum = Math.max(...logits);
    const weights = logits.map((value) => Math.exp(value - maximum));
    const total = weights[0] + weights[1] + weights[2];
    const probabilities = weights.map((value) => value / total);
    const outcome = homeGoals > awayGoals ? 0 : homeGoals === awayGoals ? 1 : 2;
    loss += maximum + Math.log(total) - logits[outcome];
    if (!derivatives) continue;
    const meanDifference = (probabilities[0] - probabilities[2]) / 2;
    const observedDifference = outcome === 0 ? 0.5 : outcome === 2 ? -0.5 : 0;
    const differenceGradient = meanDifference - observedDifference;
    const drawGradient = probabilities[1] - (outcome === 1 ? 1 : 0);
    const differenceVariance =
      (probabilities[0] + probabilities[2]) / 4 -
      meanDifference * meanDifference;
    const drawVariance = probabilities[1] * (1 - probabilities[1]);
    const covariance = -meanDifference * probabilities[1];
    const features = [
      [home, 1],
      [away, -1],
      [homeIndex, 1],
    ];
    for (const [row, coefficient] of features) {
      gradient[row] += coefficient * differenceGradient;
      for (const [column, otherCoefficient] of features)
        hessian[row][column] +=
          coefficient * otherCoefficient * differenceVariance;
      hessian[row][drawIndex] += coefficient * covariance;
      hessian[drawIndex][row] += coefficient * covariance;
    }
    gradient[drawIndex] += drawGradient;
    hessian[drawIndex][drawIndex] += drawVariance;
  }
  return { loss, gradient, hessian };
}

// Cholesky solve: the positive ridge penalty makes the Hessian positive definite,
// including disconnected opening-round fixtures and unbeaten/winless clubs.
function solvePositiveDefinite(matrix, vector) {
  const size = vector.length;
  const lower = Array.from({ length: size }, () => Array(size).fill(0));
  for (let row = 0; row < size; row++) {
    for (let column = 0; column <= row; column++) {
      let value = matrix[row][column];
      for (let index = 0; index < column; index++)
        value -= lower[row][index] * lower[column][index];
      if (row === column) {
        if (!(value > 0) || !Number.isFinite(value))
          throw Error("Schedule model Hessian is not positive definite");
        lower[row][column] = Math.sqrt(value);
      } else lower[row][column] = value / lower[column][column];
    }
  }
  const intermediate = Array(size).fill(0),
    solution = Array(size).fill(0);
  for (let row = 0; row < size; row++) {
    let value = vector[row];
    for (let column = 0; column < row; column++)
      value -= lower[row][column] * intermediate[column];
    intermediate[row] = value / lower[row][row];
  }
  for (let row = size - 1; row >= 0; row--) {
    let value = intermediate[row];
    for (let column = row + 1; column < size; column++)
      value -= lower[column][row] * solution[column];
    solution[row] = value / lower[row][row];
  }
  return solution;
}

function fitDavidson(clubCount, matches, options = {}) {
  const penalty = options.penalty ?? SCHEDULE_PENALTY;
  if (!(penalty > 0) || !Number.isFinite(penalty))
    throw Error("Expected positive finite model penalty");
  let parameters =
    options.initialParameters?.slice() || Array(clubCount + 2).fill(0);
  let converged = false,
    iterations = 0,
    gradientNorm = Infinity;
  for (; iterations < 50; iterations++) {
    const { loss, gradient, hessian } = davidsonObjective(
      parameters,
      clubCount,
      matches,
      penalty,
    );
    gradientNorm = Math.max(...gradient.map(Math.abs));
    if (gradientNorm < 1e-7) {
      converged = true;
      break;
    }
    const direction = solvePositiveDefinite(hessian, gradient);
    const descent = gradient.reduce(
      (sum, value, index) => sum + value * direction[index],
      0,
    );
    let step = 1,
      accepted = false;
    for (let attempt = 0; attempt < 30; attempt++, step /= 2) {
      const candidate = parameters.map(
        (value, index) => value - step * direction[index],
      );
      const nextLoss = davidsonObjective(
        candidate,
        clubCount,
        matches,
        penalty,
        false,
      ).loss;
      if (nextLoss <= loss - 1e-4 * step * descent + 1e-12) {
        parameters = candidate;
        accepted = true;
        break;
      }
    }
    if (!accepted) break;
  }
  if (!converged) {
    gradientNorm = Math.max(
      ...davidsonObjective(
        parameters,
        clubCount,
        matches,
        penalty,
      ).gradient.map(Math.abs),
    );
    converged = gradientNorm < 1e-6;
  }
  return {
    strengths: parameters.slice(0, clubCount),
    homeAdvantage: parameters[clubCount],
    logDraw: parameters[clubCount + 1],
    parameters,
    converged,
    iterations,
    gradientNorm,
  };
}

function checkedDavidsonFit(clubCount, matches, options) {
  const model = fitDavidson(clubCount, matches, options);
  if (!model.converged)
    throw Error("Schedule model did not converge; use raw points");
  return model;
}

function expectedPoints(model, team, opponent, atHome) {
  const difference =
    model.strengths[team] -
    model.strengths[opponent] +
    (atHome ? model.homeAdvantage : -model.homeAdvantage);
  const [win, draw] = davidsonProbabilities(difference, model.logDraw);
  return 3 * win + draw;
}

// Reference schedule: every other club equally often, 50% home and 50% away.
// Averaging probabilities (not the opponents' ratings) respects the nonlinear model.
function balancedExpectedPoints(model) {
  return model.strengths.map((_, team) => {
    let total = 0;
    for (let opponent = 0; opponent < model.strengths.length; opponent++) {
      if (opponent === team) continue;
      total +=
        (expectedPoints(model, team, opponent, true) +
          expectedPoints(model, team, opponent, false)) /
        2;
    }
    return total / (model.strengths.length - 1);
  });
}

function fixtureCorrections(model, reference, home, away) {
  return [
    reference[home] - expectedPoints(model, home, away, true),
    reference[away] - expectedPoints(model, away, home, false),
  ];
}

function createScheduleState() {
  return { nextIndex: 0, parameters: null, home: [], away: [] };
}

function scheduleCorrections(season, matchesPerClub, mode) {
  if (![1, 2].includes(mode)) throw Error("Unknown schedule mode");
  let cache = scheduleCache.get(season);
  if (!cache) {
    cache = { retrospective: null, preMatch: createScheduleState() };
    scheduleCache.set(season, cache);
  }
  const clubCount = season.teams.length;
  let corrections;
  if (mode === 1) {
    if (!cache.retrospective) {
      const model = checkedDavidsonFit(clubCount, season.matches);
      const reference = balancedExpectedPoints(model);
      cache.retrospective = { home: [], away: [] };
      for (const [, home, away] of season.matches) {
        const [homeCorrection, awayCorrection] = fixtureCorrections(
          model,
          reference,
          home,
          away,
        );
        cache.retrospective.home.push(homeCorrection);
        cache.retrospective.away.push(awayCorrection);
      }
    }
    corrections = cache.retrospective;
  } else {
    const state = cache.preMatch;
    const neededCounts = Array(clubCount).fill(0);
    let lastNeededIndex = -1;
    for (let index = 0; index < season.matches.length; index++) {
      const [, home, away] = season.matches[index];
      if (
        neededCounts[home] < matchesPerClub ||
        neededCounts[away] < matchesPerClub
      )
        lastNeededIndex = index;
      neededCounts[home]++;
      neededCounts[away]++;
    }
    while (state.nextIndex <= lastNeededIndex) {
      const start = state.nextIndex,
        date = season.matches[start][0];
      let end = start;
      while (end < season.matches.length && season.matches[end][0] === date)
        end++;
      // All fixtures on a date share a fit using strictly earlier dates. No intraday ordering is inferred.
      const model = checkedDavidsonFit(
        clubCount,
        season.matches.slice(0, start),
        { initialParameters: state.parameters },
      );
      const reference = balancedExpectedPoints(model);
      for (let index = start; index < end; index++) {
        const [, home, away] = season.matches[index];
        const [homeCorrection, awayCorrection] = fixtureCorrections(
          model,
          reference,
          home,
          away,
        );
        state.home[index] = homeCorrection;
        state.away[index] = awayCorrection;
      }
      state.parameters = model.parameters;
      state.nextIndex = end;
    }
    corrections = state;
  }
  const counts = Array(clubCount).fill(0),
    totals = Array(clubCount).fill(0);
  for (let index = 0; index < season.matches.length; index++) {
    const [, home, away] = season.matches[index];
    if (counts[home]++ < matchesPerClub)
      totals[home] += corrections.home[index];
    if (counts[away]++ < matchesPerClub)
      totals[away] += corrections.away[index];
  }
  // Avoid spurious percentile tie breaks from roundoff on balanced schedules.
  return totals.map((value) => (Math.abs(value) < 1e-10 ? 0 : value));
}

function adjustedTable(season, matches, mode) {
  const standings = buildTable(season, matches);
  if (!standings || !mode) return standings;
  const corrections = scheduleCorrections(season, matches, mode);
  return standings.map((club) => ({
    ...club,
    correction: corrections[season.teams.indexOf(club.name)],
  }));
}
