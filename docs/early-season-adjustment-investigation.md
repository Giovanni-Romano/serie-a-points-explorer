# Why the adjusted-points correlation curves are close to raw points

This diagnostic uses the same 22 completed 20-club seasons (2004–05 through 2025–26), 440 club-seasons, and unchanged **Before each match** corrections as the website. It pools all team-season pairs at each horizon. The final target is raw final points; the remaining target is raw remaining points per game. No confidence bands, significance tests, or model tuning are performed.

Reproduce with `node scripts/diagnose-early-adjustment.cjs`. Complete per-horizon covariance decompositions and paired season differences are saved in [early-season-adjustment-diagnostics.json](early-season-adjustment-diagnostics.json), with an input fingerprint.

## Observed differences

| Matches | Final: raw r | Final: adjusted r | Difference | Remaining: raw r | Remaining: adjusted r | Difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 0.64689 | 0.63774 | −0.00915 | 0.50721 | 0.50094 | −0.00627 |
| 10 | 0.83243 | 0.82934 | −0.00309 | 0.66977 | 0.66972 | −0.00005 |
| 13 | 0.86583 | 0.86642 | +0.00059 | 0.67559 | 0.68046 | +0.00487 |
| 19 | 0.92103 | 0.92157 | +0.00054 | 0.68238 | 0.68533 | +0.00295 |
| 30 | 0.97423 | 0.97452 | +0.00028 | 0.53030 | 0.53756 | +0.00726 |
| 37 | 0.99717 | 0.99700 | −0.00017 | 0.27360 | 0.28178 | +0.00818 |

Across horizons 1–37, the unweighted mean difference is **−0.00241 for the final outcome** and **+0.00218 for remaining matches**. The adjustment improves the pooled coefficient at 16/37 final-outcome horizons and 27/37 remaining-match horizons. These neighboring horizons reuse data; they are not independent replications or a significance test. Nor does a pooled improvement imply improvement in every season: at match 13, 10/22 seasons improve for final points and 11/22 for remaining points; at match 30, those counts are 11/22 and 15/22.

## The correction changes the predictor only slightly

Write A = P + C, where P is raw early points and C is the schedule correction. Across the 440 club-seasons:

| Matches | SD of raw points | SD of correction, points | Correlation of raw and adjusted points |
| --- | ---: | ---: | ---: |
| 5 | 3.411 | 0.648 | 0.98181 |
| 10 | 5.728 | 0.779 | 0.99081 |
| 13 | 7.014 | 0.818 | 0.99334 |
| 19 | 9.599 | 0.596 | 0.99814 |
| 30 | 14.346 | 0.907 | 0.99802 |

The predictors therefore order clubs very similarly. A small correction can still matter to a particular club's historical comparison without substantially changing a league-wide correlation.

The exact identity

`Cor(P+C,Y) = [Cov(P,Y)+Cov(C,Y)] / sqrt{[Var(P)+2Cov(P,C)+Var(C)] Var(Y)}`

shows why adding a correction does not necessarily increase correlation: it changes both target covariance and predictor variance. The diagnostic reconstructs every adjusted coefficient from this identity and checks agreement to 1e-10.

Only correction information beyond raw points can add a new linear signal. The partial correlation between C and the target, controlling for P, is approximately 0.018 at match 5, 0.061 at match 10, 0.110 at match 13, 0.095 at match 19, and 0.156 at match 30. A small positive partial correlation does not guarantee improvement when the correction is added with its fixed coefficient of one. These are descriptive associations, not externally validated forecasting gains or measures of the correction's causal accuracy.

## Why the two outcome views differ

For final points, already earned raw points belong to the target. Correcting them to a balanced-schedule interpretation can improve estimated comparability without improving association with the actual final total. Later in the year, raw points already correlate very strongly with the final total, leaving little room for an increase.

Remaining-match performance excludes those already earned points, so the final-total overlap is absent. The adjustment offers modest positive pooled gains across much of the middle/later season in this archive, but gains are not uniform. Near the end, very few remaining matches make the outcome intrinsically variable.

For fixed m and N=38, the targets obey `Y_remaining = (Y_final − P)/(38−m)`. After controlling linearly for P, their residuals are proportional. Consequently the partial C–target correlation is the same in both views; different headline correlation gains do not imply contradictory incremental signals.

## The objective and information set matter

The correction estimates the expected-points difference between a balanced schedule and fixtures actually played. It is not a fitted forecast of final or remaining raw points. Historical carryover and innovation settings were selected for match-outcome log loss, not for maximizing these point correlations. Better W/D/L forecasts do not guarantee that this transformed points statistic has a higher correlation with either target.

The pre-match method also accumulates corrections assessed under changing information sets. Early estimates can be inaccurate; they are not revised using later results. The retrospective full-season fit would use future information and is not an admissible predictive substitute in this analysis. The current diagnostic does not establish how much of the small gain is attributable specifically to estimation error versus the objective mismatch or genuinely limited schedule variation.

## Conclusion and possible follow-up

There is no evidence here of a missing correction or a pooling arithmetic error. The adjusted statistic is very close to raw points, its additional linear association is limited, and its balanced-schedule purpose differs from predicting actual raw outcomes. For these descriptive curves, the current adjustment does **not** show a clear, consistent final-outcome advantage, and offers only small pooled gains for remaining matches.

The model is left unchanged. If prediction becomes the objective, a separate rolling, held-out forecasting comparison should test raw points, corrections, and strength estimates as distinct predictors, with identical historical information cutoffs and evaluation on seasons not used to select the forecasting rule. This would test a new forecasting model rather than silently retune the schedule-adjustment formula to these displayed curves.
