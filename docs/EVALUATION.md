# Evaluation (Phase I, December 2026)

How well does the grader agree with a real teacher? Measured on real handwritten scripts.

## Setup
- **Data:** Dinesh K P, Anna University, Mendeley Data V1 (2026), DOI 10.17632/sf3kvjwknt.1, CC BY 4.0
  (see DEMO-DATA.md). 50 scripts, Part II: Q21–Q35, 2 marks each, the dataset's own answer key as key
  points. Ground truth = the dataset teacher's mark per question.
- **Teacher marks, handled explicitly:** blank cell = not attempted = 0 (182 cells; also reported with
  numeric cells only); "NC"/"NM" excluded (3); one mark above 2 (Q34) clipped to 2.
- **Split:** fixed seed 2026, 10 dev scripts (choose settings) / 40 test scripts (report). Chosen before
  any result was seen; never re-drawn.
- **Conditions** (one model throughout, no fallback to other models):
  - A **crop**: locate each answer, crop it, grade the crops (our pipeline, strictness 0.5)
  - B **whole page**: all pages and all 15 questions in one call (no cropping)
  - C **lenient**: A's crops re-graded at strictness 0.2
  - D **repeat**: A run twice more on the dev scripts (run-to-run consistency)
- **Models:** gemini-3.5-flash-lite (all conditions, all 50); gemini-3.6-flash (A, the 40 test scripts).
- **Metrics:** per answer: exact agreement, within ½ mark, MAE, bias, quadratic weighted kappa (5
  categories 0–2 in halves); per script: Pearson r, Spearman ρ, MAE and bias of the total; confidence
  AUROC (does low confidence point at answers off by ≥1 mark?); paired bootstrap 95% CIs by script.
- **Reproduce:** `backend/scripts/evaluate.py` (resumes, never grades twice), `backend/scripts/analyze.py`.
  Results: `backend/data/eval/<model>/` (git-ignored with the dataset).

## Results: test split, 40 scripts, 598 answers (blank = 0)

| | A crop | B whole page | C lenient | A, gemini-3.6-flash |
|---|---|---|---|---|
| exact agreement | 63.0% | 65.4% | 65.1% | 57.9% |
| within ½ mark | 72.1% | 75.6% | 73.7% | 70.6% |
| MAE (of 2) | 0.367 | 0.331 | 0.349 | 0.414 |
| bias per answer | −0.19 | −0.16 | −0.15 | −0.29 |
| QWK | 0.722 | 0.754 | 0.738 | 0.683 |
| total r / ρ | 0.79 / 0.80 | 0.82 / 0.84 | 0.81 / 0.78 | 0.82 / 0.83 |
| total bias (of 30) | −2.8 | −2.3 | −2.3 | −4.3 |
| confidence AUROC | 0.72 | 0.72 | 0.71 | 0.68 |

Numeric teacher marks only (440 answers): QWK A 0.573, B 0.608, C 0.593, 3.6-flash 0.537; the ranking
(total r 0.81–0.84) holds.

**Pipeline (A, 3.5-flash-lite):** 559 of the 568 answers the teacher marked were located on the page
(98.4%; 3.6-flash 97.1%); median 2 min per script (3.6-flash 3 min).

**Consistency (10 dev scripts, 3 runs of A):** identical mark in all 3 runs for 76.7% of answers; a
script's total moves by 0.70 of 30 (mean SD); QWK between runs 0.95–0.97. For context only (different
data): two human markers in Tonmoy et al. (2026) agreed at QWK 0.551 mean, 0.592 best pair.

## Findings
1. **Substantial agreement, stricter than the teacher.** QWK 0.72; students are ranked broadly as the
   teacher ranks them; the grader gives about 2.5–3 marks fewer of 30 under every setting.
2. **Dev split did not separate the settings** (MAE 0.393 / 0.406 / 0.386 for A / B / C), so by the
   pre-set rule the pipeline stays A. On test, B is slightly better than A (MAE difference −0.035,
   95% CI −0.064 to −0.009): real but small. A is kept because cropping is what gives per-answer page
   highlights, evidence and the per-question copy check.
3. **The strictness setting barely moves marks** (C vs A not significant: CI −0.038 to 0.002). It does
   not close the gap with the teacher.
4. **A stronger model widens the gap.** gemini-3.6-flash ranks as well (r 0.82) but is stricter still
   (−4.3 of 30; MAE +0.047, CI 0.014 to 0.080). The largest disagreement, Student_39 (teacher 20), got
   6 from 3.5-flash-lite and 7 from 3.6-flash; the grader's reasons show answers on the wrong concept
   (e.g. overfitting explained as missing values) that the teacher gave full marks. The gap is largely
   literal answer-key marking vs this teacher's generosity, not misreading handwriting.
5. **Confidence is only a weak signal** (AUROC ≈ 0.7). Every grade still goes through teacher review.

## Consequences for the product
- Keep the crop pipeline and gemini-3.5-flash-lite (free, faster, closer to the teacher).
- The teacher review gate is required, not optional: it is where generous marks are given, and every
  change is logged as ground truth for later calibration (Phase II).
- Do not present the model's confidence as a guarantee in the UI.

## Limits
One exam, one subject, one teacher, short answers only; 50 scripts. No second human marker on this
data yet, so the human-human comparison is borrowed from another dataset.
