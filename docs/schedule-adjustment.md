# Schedule adjustment: review and replacement

The previous procedures were heuristics, not defensible estimates of the points caused by a schedule. They have been replaced by a regularized Bradley–Terry–Davidson outcomes model and an explicit balanced-schedule expected-points correction. Raw points, raw table positions, historical data, and the raw-points chart reference line are retained.

## Problems with the previous implementation

- **Confounded calibration.** Regressing all clubs' points on average opponent strength does not isolate schedule difficulty. Clubs differ in ability, a strong club cannot play itself, opponents' results depend on their own schedules, and observations within a season are dependent. The slope was not a causal schedule effect.
- **An imposed sign.** Taking the absolute value of that slope forced a bonus for higher schedule z-scores even when the data estimated the opposite relationship. This is neither ordinary regression adjustment nor an explicitly fitted constrained model.
- **Arbitrary scale.** Standardizing separately within every season makes a small schedule imbalance and a large one comparable in z-score units. The resulting points multiplier changes with cohort filters and need not represent the target season's imbalance.
- **Ex-post feedback.** Opponents' final raw points include their matches against the focal club. Beating an opponent makes that opponent look weaker, mechanically reducing its measured difficulty. Raw final points also ignore the opponents' schedules. Retrospective data are legitimate for an explicitly retrospective model, but cannot justify an in-season or causal claim.
- **Unstable in-season inputs.** Opponent PPG is especially noisy with few games, and a club with no games was treated as having zero strength rather than unknown strength. Home advantage was omitted.
- **Unstated uncertainty.** Neither method provided an uncertainty model. Historical frequencies were descriptive, not hypothesis-test probabilities. Float-valued adjusted points also generally have no meaningful sample mode.

These problems are properties of the procedure, regardless of which tool or author produced it. They do not invalidate raw-point comparisons.

## Literature and method selection

| Approach | Relevant literature | Assessment for this explorer |
| --- | --- | --- |
| Recursive schedule ratings / least squares | [Csató (2021), *Coronavirus and sports leagues*](https://arxiv.org/abs/2005.02280) | Directly addresses incomplete football schedules and motivates accounting for opponents' opponents. A useful alternative for rankings, but a rating still needs an additional mapping to the explorer's 3–1–0 points scale and an explicit treatment of draws and venue. |
| Poisson score models | [Dixon & Coles (1997)](https://doi.org/10.1111/1467-9876.00065); [Ley, Van de Wiele & Van Eetvelde (2019)](https://www.statmod.org/smij/Vol19/Iss1/Ley/Abstract.html) | A strong alternative that uses goal information and can predict scorelines. Ley et al. found Poisson variants best in their comparison. More attack/defence and low-score modelling is needed; predictive superiority here has not been tested. |
| Outcome-based paired comparisons with draws and home effect | [Davidson (1970)](https://doi.org/10.1080/01621459.1970.10481082); [Davidson & Beaver (1977)](https://doi.org/10.2307/2529467); [footBayes model documentation](https://leoegidi.github.io/footBayes/articles/bradley-terry-davidson.html) | **Selected.** Estimates relative club strengths jointly, directly models W/D/L probabilities, accommodates home advantage, and maps naturally to expected league points. |

The selection favours a transparent, small, browser-compatible outcomes model that matches the points-based purpose. It is not a claim that Davidson is universally the best football predictor. The footBayes documentation provides an accessible football implementation and Gaussian-prior formulation; this repository uses a deterministic penalized likelihood fit, not footBayes or posterior sampling.

## Probability model and estimation

For home club `i`, away club `j`, log strengths `r`, home effect `h`, and log draw parameter `t`, define:

```text
d = r[i] - r[j] + h
[P(home win), P(draw), P(away win)] = softmax([d/2, t, -d/2])
E(points for home) = 3 P(home win) + P(draw)
E(points for away) = 3 P(away win) + P(draw)
```

All parameters are fitted jointly by minimizing negative log likelihood plus `0.5 × sum(parameter²)`. This is a MAP estimate under independent `N(0,1)` priors on log strengths, home effect and log draw parameter. The fixed penalty is **1**; it is not fitted to the selected cohort or changed by filters. It was chosen as an explicit shrinkage default before the predictive diagnostic below, not optimized on its evaluation period. Penalties 0.5 and 2 are checked for sensitivity.

The quadratic penalty makes the objective strictly convex, fixes the common strength offset, and keeps estimates finite with separated or disconnected early fixtures. Newton steps use the analytic gradient and Hessian, a Cholesky solve, and backtracking. Fits must converge; a failure displays an unavailable-adjustment message instead of silently assigning a correction. With no matches the prior gives equal strengths, no home effect, and equal outcome probabilities. Parameters are re-estimated from the season itself, with no preseason team ratings or hyperparameters trained on future seasons.

## The points correction

For each focal club and each of its first M fixtures:

1. Hold its fitted strength fixed.
2. Compute expected points against the actual opponent at the actual venue.
3. Compute reference expected points against every **other** club equally often, half at home and half away. Average the individual expected points, not the opponent ratings, because the probability model is nonlinear.
4. Add `reference expected points − actual-fixture expected points` to its observed points.

```text
correction[i] = sum over first M fixtures (E[balanced fixture] − E[actual fixture])
adjusted points[i] = raw points[i] + correction[i]
```

This balanced-schedule standardization is this application's explicit use of the established model; it is not a formula claimed to be prescribed by Davidson's papers. It preserves the club's observed performance relative to its fitted fixture expectations while changing the reference schedule. A positive correction means the net opponent/venue mix was harder for that club. Strong and weak clubs can have different corrections for the same opponents.

The selected club is still the club at position n in the **raw reconstructed table**. Clubs are not re-ranked after adjustment. Tied raw-point clubs can have different adjusted values, so the existing goal-difference/goal-scored/name tie-break can affect which club is analysed.

### Using latest results (ex-post)

Fit one model using **all available results in that season**, then use it for every fixture's actual and reference expectations. Complete historical seasons use their final results. The live season uses its available snapshot and is explicitly provisional. Later results can change earlier retrospective adjustments. On a completed balanced double round robin, every club's correction is zero to numerical precision, whatever the fitted abilities and home effect.

### Using results before each match (in-season)

Before each match date, fit using only results on **strictly earlier dates** in the same season. Freeze this fit for all fixtures on that date, then make that day's results available for the next date. No intraday ordering is invented from date-only data. Both actual and reference expectations for a fixture use that same pre-match fit. This is a sequence of expanding-window static fits, not a fully dynamic latent-strength model or a recent-form estimator. As ratings evolve, a complete season's in-season correction need not be zero.

The first date has no learned strength or venue differences, so its corrections are zero. Early-season estimates remain particularly uncertain even though regularization makes them finite.

### Display and export

The evidence table reports a **correction in points**, replacing schedule z-scores. CSV includes `schedule_correction_points`, `raw_points`, `schedule_mode`, and `schedule_model`. Manual P is interpreted as hypothetical raw points for the archived club and receives that club's correction. An adjusted calculation without the archived club's first M fixtures is unavailable; raw-P tests remain possible. The dashed blue raw-points line is preserved. Mode is shown for raw points only, because adjusted values are continuous.

## Validation and practical limits

Run:

```bash
python3 scripts/build-pages.py --check
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
node scripts/validate-schedule.cjs
```

The tests check analytic derivatives against finite differences, stable probabilities, finite fits with empty/separated/disconnected data, opponent and venue correction signs, zero ex-post correction on balanced schedules, team-index invariance, cache consistency, no future/same-date leakage, cohort-independent corrections, raw-method preservation, and page/export behaviour.

The reproducible predictive diagnostic uses all 22 embedded seasons from 2004–05 through 2025–26, with 8,360 matches. Each forecast uses only earlier dates in that season; the baseline is add-one-smoothed earlier-date home-win/draw/away-win frequencies. The fitted model uses the same fixed penalty as the application. No ex-post predictions are presented as forecasts. The complete results, data fingerprint, and model-source fingerprint are in [schedule-validation.json](schedule-validation.json).

| Period | Matches | Davidson log loss | Frequency baseline log loss | Davidson multiclass Brier | Frequency baseline Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2004–2015 | 4,560 | 1.0220 | 1.0735 | 0.6138 | 0.6484 |
| 2016–2025 | 3,800 | 1.0066 | 1.0878 | 0.6020 | 0.6591 |

Lower scores are better. For 2016–2025, penalties 0.5 and 2 gave log loss 1.0147 and 1.0076 respectively, versus 1.0066 at the fixed default 1. These are sensitivity results, not a search used to select the best penalty on that period. All recorded fits converged.

This is evidence that the sequential probability model improves on a simple no-team-strength baseline on this dataset. It is **not** a proof of unbiased schedule corrections, causal fairness, calibrated confidence intervals, or superiority to Poisson/Elo/dynamic alternatives. No sampling confidence interval or significance claim is made for the score difference; fixtures and seasons are dependent.

Additional limits:

- The model assumes stable ability within each fitted window, one common home effect and one common draw parameter. Injuries, lineups, managerial changes and fixture congestion are unobserved.
- Outcome-only modelling intentionally discards goal margins. The priors and balanced reference schedule are modelling choices, not uniquely correct definitions of fairness.
- MAP plug-in estimates omit parameter and model uncertainty. Historical percentages remain descriptive and seasons are not exchangeable experiments.
- Corrected points are not official points, are not guaranteed to sum to a fixed league total, and may fall outside `[0, 3M]`. They are not clipped, since clipping would distort the correction.
- Historical ex-post models have more information than an incomplete live-season model. Neither that difference nor changes in football across eras are erased by adjustment.
