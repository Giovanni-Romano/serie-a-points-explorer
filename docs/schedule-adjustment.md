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

All parameters are fitted jointly by minimizing negative log likelihood plus `0.5 × sum(precision[k] × (parameter[k] − priorMean[k])²)`. This is a MAP estimate under Gaussian priors. Without usable historical data it reduces to independent `N(0,1)` priors. The prior information is independent of historical cohort filters.

The quadratic penalty makes the objective strictly convex, fixes the common strength offset, and keeps estimates finite with separated or disconnected early fixtures. Newton steps use the analytic gradient and Hessian, a Cholesky solve, and backtracking. Fits must converge; a failure displays an unavailable-adjustment message instead of silently assigning a correction. With no matches the fit recovers the prior means exactly.

### Informative preseason priors

Earlier results can inform starting strength rather than forcing every club to start equal. Dynamic strength models motivate borrowing information through time ([Cattelan, Varin & Firth, 2013](https://doi.org/10.1111/j.1467-9876.2012.01046.x)); a football case study explicitly uses previous-season posteriors to construct next-season priors ([Ribeiro et al., 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11949986/)). The following is this application's empirical-Bayes approximation, not an implementation of either paper's full model.

- Only completed earlier seasons whose **every fixture predates the target season's first match** are eligible. A complete season must contain exactly one directed home/away pairing for every pair of clubs. The live season cannot supply a completed prior for the following year.
- The latest eligible season supplies returning clubs' strength means, home advantage and draw propensity. Club identities use the shared canonical-name map. Information older than three seasons is discarded; missing history falls back to `N(0,1)`.
- Each source season is fitted independently with the original neutral priors. Its inverse penalized Hessian provides approximate marginal parameter variances. We do not recursively count the same older results through a chain of posterior-as-prior fits.
- For a returning club, with gap `g`, carryover `rho`, previous mean `m` and variance `v`, the new mean before recentering is `rho^g × m`. Its variance is `rho^(2g) × v + q × sum(rho^(2j), j=0,…,g−1)`. The innovation variance `q` allows for squad changes and other season-to-season changes rather than treating last year's estimate as certain.
- A club absent from the source roster gets a broader prior learned from earlier league entrants. Entrants are identified only where consecutive completed rosters are available within the preceding five-year window; the label does not establish a club's promotion history. The group mean is shrunk towards zero as `sum(strength)/(n+5)`. The variance is at least 1 and otherwise includes both between-entrant variation and average estimation variance. Without such observations the club starts at mean 0, variance 1. No Serie B performance is available or inferred.
- Strength means are recentered over the **current** roster, since promotions and relegations change league composition. Home advantage and log draw propensity retain the source means, with source variance plus `0.25 × g`. Their uncertainty therefore grows across missing seasons too.

### Rolling selection of prior settings

The carryover fraction and strength innovation variance are now selected **separately before each target season**, replacing the fixed 2004–2015 calibration block. This follows the chronological principle of [rolling-origin cross-validation](https://otexts.com/fpp3/tscv.html): a prediction's validation and training information must precede the event being predicted.

1. Take the latest **ten completed earlier seasons** whose results all predate the target season's first fixture. Use fewer when fewer are available. These are completed-season counts, so the calendar span can exceed ten years when archives have gaps.
2. Within each calibration season, replay six candidates (`rho ∈ {0.5, 0.75, 1}`, `q ∈ {0.5, 1}`). Their starting priors use only still-earlier completed seasons, and every match prediction uses strictly earlier dates. The target season contributes no outcomes to this comparison.
3. Pool their log losses on fixtures where both clubs have fewer than five prior appearances. Choose the lowest pooled early-match loss among candidates whose pooled full-season loss is no worse than the neutral-prior baseline on those same seasons. Numerical ties favour `rho=0.75, q=0.5`.
4. Require at least **three prior-bearing calibration seasons** with valid score inputs. With less history, unavailable/stale scores, or no qualifying candidate, use `rho=0.75, q=0.5`. If there is no usable source season for the strength prior itself, retain the neutral `N(0,1)` fallback.
5. Freeze the selected settings for the whole target season. They do not change with that season's results or the website's cohort filters. Recalibrate when evaluating the next season.

For **2026–27**, the calibration window is **2016–17 through 2025–26**. It currently selects `rho=1, q=0.5`. Historical analyses use their own earlier windows, never this latest window. There is no longer a permanent 2015 cutoff.

The ten-season window and three-season minimum are explicit design choices, not claimed to be statistically optimal. A rolling window emphasizes recent conditions; an expanding window would instead give all earlier calibration seasons a place in the score. Earlier results can still supply the starting priors needed to replay calibration seasons. Future-season information is excluded under either design.

Candidate losses are precomputed in `src/prior-calibration.js`, keeping the standalone website responsive. Runtime selection checks each row's input fingerprint, which includes both its own outcomes and the older seasons used for its priors. The page builder additionally checks SHA-256 fingerprints of the model, canonical-name map and historical data. Rebuild scores with `node scripts/calibrate-priors.cjs` after changing those inputs, then regenerate the pages. A live snapshot update within the existing season does not alter historical calibration inputs.

Both website methods share the same starting prior and rolling settings; they differ only in which current-season results enter each fit.

This is a diagonal Laplace/empirical-Bayes approximation. It ignores posterior correlations and uncertainty in estimated hyperparameters and group means. Recentring also induces correlations not retained in the diagonal approximation. It is not a full Bayesian dynamic posterior, and it cannot observe transfers, injuries or managerial changes.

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

The first date can now have nonzero corrections based on earlier-season ratings and venue effects. Without usable history the first-date corrections remain zero. Early-season estimates remain uncertain even though historical priors and regularization stabilize them.

### Display and export

The evidence table reports a **correction in points**, replacing schedule z-scores. CSV includes `schedule_correction_points`, `raw_points`, `schedule_mode`, and `schedule_model`. Manual P is interpreted as hypothetical raw points for the archived club and receives that club's correction. An adjusted calculation without the archived club's first M fixtures is unavailable; raw-P tests remain possible. The dashed blue raw-points line is preserved. Mode is shown for raw points only, because adjusted values are continuous.

## Validation and practical limits

Run:

```bash
python3 scripts/build-pages.py --check
node --test tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
node scripts/validate-schedule.cjs
node scripts/validate-priors.cjs
```

The tests check analytic derivatives against finite differences, stable probabilities, finite fits with empty/separated/disconnected data, opponent and venue correction signs, zero ex-post correction on balanced schedules, team-index invariance, cache consistency, no future/same-date leakage, cohort-independent corrections, historical-prior eligibility and alias matching, neutral fallbacks, nonzero-prior derivatives, rolling-window cutoffs, stale calibration rejection, insufficient-history fallback, raw-method preservation, and page/export behaviour.

The reproducible predictive diagnostic uses all 22 embedded seasons from 2004–05 through 2025–26, with 8,360 matches. Each forecast uses historical preseason priors and only earlier dates in that season; the baseline is add-one-smoothed earlier-date home-win/draw/away-win frequencies. The fitted model uses the same fixed penalty as the application. No ex-post predictions are presented as forecasts. The complete results, data fingerprint, and model-source fingerprint are in [schedule-validation.json](schedule-validation.json).

| Period | Matches | Davidson log loss | Frequency baseline log loss | Davidson multiclass Brier | Frequency baseline Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2004–2015 | 4,560 | 1.0054 | 1.0735 | 0.6026 | 0.6484 |
| 2016–2025 | 3,800 | 0.9824 | 1.0878 | 0.5847 | 0.6591 |

Lower scores are better. For 2016–2025, multiplying current prior precisions by 0.5 and 2 gave log loss 0.9946 and 0.9755 respectively, versus 0.9824 at the fixed default multiplier 1. These are sensitivity results, not a search used to select the best penalty on that period. All recorded fits converged.

### Early-season comparison with equal-strength priors

The walk-forward comparison in [prior-validation.json](prior-validation.json) recalibrates before each evaluated season using only earlier completed seasons. It compares neutral priors, the previous fixed-setting approach, and the new rolling rule. The original neutral-prior diagnostic is retained in [schedule-neutral-prior-validation.json](schedule-neutral-prior-validation.json), corresponding to the model before this update.

| 2016–2025 fixtures | Matches | Neutral priors: log loss | Historical priors: log loss | Neutral priors: Brier | Historical priors: Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| Both clubs within their first five appearances | 495 | 1.0837 | 0.9826 | 0.6561 | 0.5833 |
| Both clubs making their season debut | 95 | 1.1131 | 0.8981 | 0.6795 | 0.5310 |
| First-five fixtures involving a club absent from the previous roster | 147 | 1.0390 | 0.9387 | 0.6270 | 0.5494 |
| All fixtures | 3,800 | 1.0066 | 0.9824 | 0.6020 | 0.5847 |

Postponements mean these subsets need not contain exactly 50 or 10 fixtures per season. Entrant subsets are roster-based, not verified promotion categories. These results support the use of historical priors, particularly early in a season. Rolling calibration selected the same settings as the previous fixed-setting model throughout 2016–2025, so their scores are identical there; no additional accuracy gain over that model is claimed. However, the later period was already examined during the earlier model work: it is a useful historical benchmark, **not an untouched test set**. Further tuning must not be justified by repeatedly optimizing this period; prospective validation remains desirable.

This is evidence that the sequential probability model improves on a simple no-team-strength baseline on this dataset. It is **not** a proof of unbiased schedule corrections, causal fairness, calibrated confidence intervals, or superiority to Poisson/Elo/dynamic alternatives. No sampling confidence interval or significance claim is made for the score difference; fixtures and seasons are dependent.

Additional limits:

- The model assumes stable ability within each fitted window, one common home effect and one common draw parameter. Injuries, lineups, managerial changes and fixture congestion are unobserved.
- Outcome-only modelling intentionally discards goal margins. The priors and balanced reference schedule are modelling choices, not uniquely correct definitions of fairness.
- MAP plug-in estimates omit parameter and model uncertainty. Historical percentages remain descriptive and seasons are not exchangeable experiments.
- Corrected points are not official points, are not guaranteed to sum to a fixed league total, and may fall outside `[0, 3M]`. They are not clipped, since clipping would distort the correction.
- Historical ex-post models have more information than an incomplete live-season model. Neither that difference nor changes in football across eras are erased by adjustment.
