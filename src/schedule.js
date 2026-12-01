// Regularized Bradley–Terry–Davidson outcomes model. See docs/schedule-adjustment.md.
// Priors use earlier completed seasons only; without usable history they are N(0, 1).
// See seasonPrior for the empirical-Bayes construction and uncertainty inflation.
const SCHEDULE_MODEL = "Davidson MAP with rolling historical priors v3";
const SCHEDULE_PENALTY = 1;
const scheduleCache = new WeakMap();
const historicalFitCache = new WeakMap();
const seasonPriorCache = new WeakMap();
const priorFingerprintCache = new WeakMap();
const DEFAULT_PRIOR_CONFIG = Object.freeze({
  carryover: 0.75,
  innovationVariance: 0.5,
});
const PRIOR_WINDOW_SEASONS = 10;
const MIN_CALIBRATION_SEASONS = 3;
// Default comes first so numerical ties use the conservative fallback settings.
const PRIOR_CANDIDATES = Object.freeze([
  DEFAULT_PRIOR_CONFIG,
  { carryover: 0.5, innovationVariance: 0.5 },
  { carryover: 1, innovationVariance: 0.5 },
  { carryover: 0.5, innovationVariance: 1 },
  { carryover: 0.75, innovationVariance: 1 },
  { carryover: 1, innovationVariance: 1 },
]);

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
  prior = null,
) {
  const size = clubCount + 2,
    homeIndex = clubCount,
    drawIndex = clubCount + 1;
  let loss = 0;
  const precisions = parameters.map(
    (_, index) => penalty * (prior?.precisions[index] ?? 1),
  );
  const residuals = parameters.map(
    (value, index) => value - (prior?.means[index] ?? 0),
  );
  const gradient = derivatives
    ? residuals.map((value, index) => precisions[index] * value)
    : null;
  const hessian = derivatives
    ? Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, column) =>
          row === column ? precisions[row] : 0,
        ),
      )
    : null;
  for (let index = 0; index < size; index++)
    loss += (precisions[index] * residuals[index] ** 2) / 2;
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
  const prior = options.prior || null;
  if (
    prior &&
    (prior.means.length !== clubCount + 2 ||
      prior.precisions.length !== clubCount + 2 ||
      !prior.means.every(Number.isFinite) ||
      !prior.precisions.every((value) => Number.isFinite(value) && value > 0))
  )
    throw Error("Invalid schedule prior");
  let parameters =
    options.initialParameters?.slice() ||
    prior?.means.slice() ||
    Array(clubCount + 2).fill(0);
  let converged = false,
    iterations = 0,
    gradientNorm = Infinity;
  for (; iterations < 50; iterations++) {
    const { loss, gradient, hessian } = davidsonObjective(
      parameters,
      clubCount,
      matches,
      penalty,
      true,
      prior,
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
        prior,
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
        true,
        prior,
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

function neutralSeasonPrior(clubCount) {
  return {
    means: Array(clubCount + 2).fill(0),
    precisions: Array(clubCount + 2).fill(1),
    sourceYear: null,
    returningClubs: 0,
    newcomerSamples: 0,
  };
}

function canonicalClubName(name) {
  return typeof canon === "function" ? canon(name) : name;
}

function completeSeasonBefore(candidate, season, lookback = 5) {
  if (
    !Number.isInteger(candidate.y) ||
    candidate.y >= season.y ||
    candidate.y < season.y - lookback
  )
    return false;
  const count = candidate.teams.length;
  if (count < 2 || candidate.matches.length !== count * (count - 1))
    return false;
  const fixtures = new Set();
  for (const [date, home, away] of candidate.matches) {
    if (
      date >= season.matches[0]?.[0] ||
      home === away ||
      home < 0 ||
      home >= count ||
      away < 0 ||
      away >= count
    )
      return false;
    fixtures.add(home + "|" + away);
  }
  return fixtures.size === count * (count - 1);
}

// Fit earlier seasons independently, so the same old matches are not repeatedly
// counted through a chain of posterior-as-prior updates.
function historicalSeasonFit(season) {
  let cached = historicalFitCache.get(season);
  if (!cached) {
    const model = checkedDavidsonFit(season.teams.length, season.matches);
    const hessian = davidsonObjective(
      model.parameters,
      season.teams.length,
      season.matches,
    ).hessian;
    const variances = model.parameters.map((_, index) => {
      const basis = Array(model.parameters.length).fill(0);
      basis[index] = 1;
      return solvePositiveDefinite(hessian, basis)[index];
    });
    cached = { model, variances };
    historicalFitCache.set(season, cached);
  }
  return cached;
}

function priorInputFingerprint(season, history) {
  // Embedded historical seasons are immutable; live refresh replaces only the current season.
  const cacheable = typeof DATA !== "undefined" && history === DATA.seasons;
  if (cacheable && priorFingerprintCache.has(season))
    return priorFingerprintCache.get(season);
  const values = (item) => [item.y, item.teams, item.matches];
  const past = history
    .filter((candidate) => completeSeasonBefore(candidate, season))
    .sort((a, b) => a.y - b.y);
  const text = JSON.stringify([
    values(season),
    past.map(values),
    season.teams.map(canonicalClubName),
    past.map((item) => item.teams.map(canonicalClubName)),
  ]);
  // Accidental stale-cache detection, not a security checksum. The build also verifies SHA-256.
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  const fingerprint = (hash >>> 0).toString(16).padStart(8, "0");
  if (cacheable) priorFingerprintCache.set(season, fingerprint);
  return fingerprint;
}

function rollingPriorSettings(
  season,
  history = typeof DATA === "undefined" ? [] : DATA.seasons,
) {
  const fallback = {
    config: DEFAULT_PRIOR_CONFIG,
    calibrationYears: [],
    fallback: true,
  };
  if (
    !Number.isInteger(season.y) ||
    !season.matches.length ||
    typeof PRIOR_CALIBRATION === "undefined"
  )
    return fallback;
  const window = history
    .filter((candidate) => completeSeasonBefore(candidate, season, Infinity))
    .sort((a, b) => a.y - b.y)
    .slice(-PRIOR_WINDOW_SEASONS);
  const rows = window
    .map((candidate) => ({
      candidate,
      row: PRIOR_CALIBRATION.seasons[String(candidate.y)],
    }))
    .filter(
      ({ candidate, row }) =>
        row &&
        row.priorSourceYear !== null &&
        row.inputFingerprint === priorInputFingerprint(candidate, history),
    );
  if (rows.length < MIN_CALIBRATION_SEASONS) return fallback;
  const baseline = rows.reduce((sum, { row }) => sum + row.neutral.allLoss, 0);
  let selected = null;
  for (let index = 0; index < PRIOR_CANDIDATES.length; index++) {
    const allLoss = rows.reduce(
      (sum, { row }) => sum + row.candidates[index].allLoss,
      0,
    );
    if (allLoss > baseline + 1e-9) continue;
    const earlyLoss = rows.reduce(
      (sum, { row }) => sum + row.candidates[index].earlyLoss,
      0,
    );
    if (!selected || earlyLoss < selected.earlyLoss - 1e-9)
      selected = { index, earlyLoss };
  }
  if (!selected)
    return {
      ...fallback,
      calibrationYears: rows.map(({ candidate }) => candidate.y),
    };
  return {
    config: PRIOR_CANDIDATES[selected.index],
    calibrationYears: rows.map(({ candidate }) => candidate.y),
    fallback: false,
  };
}

// Empirical-Bayes, diagonal Laplace approximation; not a full dynamic posterior.
// Settings are selected from completed earlier seasons, never from cohort filters.
function seasonPrior(
  season,
  history = typeof DATA === "undefined" ? [] : DATA.seasons,
  config = null,
) {
  const prior = neutralSeasonPrior(season.teams.length);
  if (!Number.isInteger(season.y) || !season.matches.length) return prior;
  const defaultConfig = config === null;
  const useCache =
    typeof DATA !== "undefined" && history === DATA.seasons && defaultConfig;
  if (useCache && seasonPriorCache.has(season))
    return seasonPriorCache.get(season);
  const eligible = history
    .filter((candidate) => completeSeasonBefore(candidate, season))
    .sort((a, b) => a.y - b.y);
  const previous = eligible.at(-1);
  // Old information beyond three seasons is not treated as a current team rating.
  if (!previous || season.y - previous.y > 3) return prior;
  const calibration = defaultConfig
    ? rollingPriorSettings(season, history)
    : null;
  if (defaultConfig) config = calibration.config;
  const gap = season.y - previous.y;
  const { model, variances } = historicalSeasonFit(previous);
  const previousIndices = new Map(
    previous.teams.map((name, index) => [canonicalClubName(name), index]),
  );
  const newcomerStrengths = [],
    newcomerVariances = [];
  for (const pastSeason of eligible) {
    const predecessor = eligible.find(
      (candidate) => candidate.y === pastSeason.y - 1,
    );
    if (!predecessor) continue; // Do not infer promotion across missing seasons.
    const oldNames = new Set(predecessor.teams.map(canonicalClubName));
    const pastFit = historicalSeasonFit(pastSeason);
    pastSeason.teams.forEach((name, index) => {
      if (!oldNames.has(canonicalClubName(name))) {
        newcomerStrengths.push(pastFit.model.strengths[index]);
        newcomerVariances.push(pastFit.variances[index]);
      }
    });
  }
  const newcomersCount = newcomerStrengths.length;
  const newcomerMean = newcomersCount
    ? newcomerStrengths.reduce((sum, value) => sum + value, 0) /
      (newcomersCount + 5)
    : 0;
  const newcomerVariance =
    newcomersCount > 1
      ? Math.max(
          1,
          newcomerStrengths.reduce(
            (sum, value) => sum + (value - newcomerMean) ** 2,
            0,
          ) /
            (newcomersCount - 1) +
            newcomerVariances.reduce((sum, value) => sum + value, 0) /
              newcomersCount,
        )
      : 1;
  const decay = config.carryover ** gap;
  let innovation = 0;
  for (let year = 0; year < gap; year++)
    innovation += config.innovationVariance * config.carryover ** (2 * year);
  season.teams.forEach((name, index) => {
    const previousIndex = previousIndices.get(canonicalClubName(name));
    if (previousIndex === undefined) {
      prior.means[index] = newcomerMean;
      prior.precisions[index] = 1 / newcomerVariance;
    } else {
      prior.means[index] = decay * model.strengths[previousIndex];
      prior.precisions[index] =
        1 / (innovation + decay ** 2 * variances[previousIndex]);
      prior.returningClubs++;
    }
  });
  // Ratings are relative to the current roster, which changes with promotion/relegation.
  const center =
    prior.means
      .slice(0, season.teams.length)
      .reduce((sum, value) => sum + value, 0) / season.teams.length;
  for (let index = 0; index < season.teams.length; index++)
    prior.means[index] -= center;
  for (let offset = 0; offset < 2; offset++) {
    const currentIndex = season.teams.length + offset,
      previousIndex = previous.teams.length + offset;
    prior.means[currentIndex] = model.parameters[previousIndex];
    prior.precisions[currentIndex] =
      1 / (variances[previousIndex] + 0.25 * gap);
  }
  prior.sourceYear = previous.y;
  prior.newcomerSamples = newcomersCount;
  prior.calibrationYears = calibration?.calibrationYears || [];
  prior.config = { ...config };
  prior.calibrationFallback = calibration?.fallback ?? false;
  if (useCache) seasonPriorCache.set(season, prior);
  return prior;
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
      const model = checkedDavidsonFit(clubCount, season.matches, {
        prior: seasonPrior(season),
      });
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
        { initialParameters: state.parameters, prior: seasonPrior(season) },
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
