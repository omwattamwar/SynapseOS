# SYNAPSEOS — PRE-REGISTERED STATISTICAL ANALYSIS PLAN (PHASE 9F)

**Document Status**: Pre-Registered & Frozen Prior to Data Collection  
**Date**: October 2, 2026  
**Protocol Reference**: `synapseos-ml/evaluation/expert_annotation_protocol.md` (Phase 9D.1)  
**Schema Reference**: `synapseos-ml/evaluation/expert_annotation_schema.json`  
**Target Dataset**: $N = 59$ real university student infrastructure complaints  
**Pairwise Sample**: $N_{\text{pairs}} = 120$ candidate-screened stratified pairs (out of 1,711 total)  
**Reviewer Cohort**: 3 independent campus facilities engineering experts (`EXPERT_01`, `EXPERT_02`, `EXPERT_03`)  

---

## 1. Overview and Pre-Registration Declaration

This document constitutes the formal, pre-registered statistical analysis plan for the SynapseOS human expert evaluation. To preserve complete scientific integrity and prevent post-hoc hypothesis generation (HARKing), p-hacking, or selective metric reporting:
1. All analytical models, statistical tests, consensus algorithms, and decision thresholds are documented here **before any human expert reviews are conducted**.
2. No empirical results comparing SynapseOS models to human expert ground truth will be generated until completed, independent reviewer submission packets are deposited and cryptographically authenticated.
3. Raw reviewer judgments will be permanently preserved in research audit logs regardless of disagreement rates.

---

## 2. Research Hypotheses

The evaluation addresses four formal research hypotheses framed in neutral, non-directional terms:

* **Hypothesis 1 ($H_1$) — Maintenance Priority Index Alignment**:
  - *Null Hypothesis ($H_{1,0}$)*: There is no monotonic rank association between the automated SynapseOS Maintenance Priority Index (MPI continuous score 0–100) and the synthesized expert reference priority score ($\rho_{\text{MPI, Expert}} = 0$).
  - *Alternative Hypothesis ($H_{1,1}$)*: There is a statistically significant monotonic association between MPI and expert reference priority scores ($\rho_{\text{MPI, Expert}} \neq 0$).
  - *Statistical Test*: Spearman's rank correlation coefficient ($\rho$) and Kendall's $\tau_b$ with 95% bootstrap confidence intervals ($B = 10,000$).

* **Hypothesis 2A ($H_{2A}$) — Text-Only Duplicate Baseline Discrimination**:
  - *Null Hypothesis ($H_{2A,0}$)*: Text-only lexical similarity (token Jaccard threshold $\ge 0.50$) achieves a pairwise $F_1$ score indistinguishable from random chance ($F_1 = 0$) against the expert pairwise duplicate consensus.
  - *Alternative Hypothesis ($H_{2A,1}$)*: Text-only lexical similarity achieves a non-zero $F_1$ score against expert consensus.
  - *Scope Limitation*: Evaluates text similarity only; does not evaluate physical campus location verification.

* **Hypothesis 2B ($H_{2B}$) — Full State Reconciliation Service Evaluation**:
  - *Status*: **STRICTLY DEFERRED**.
  - *Rationale*: The full `StateReconciliationService` relies on building/room coordinates, maintenance history, and digital twin telemetry, which are absent in the text-only student complaint dataset. This hypothesis is deferred to live telemetry deployments.

* **Hypothesis 3 ($H_3$) — Safety Action Protocol Alignment**:
  - *Null Hypothesis ($H_{3,0}$)*: The distribution of safety actions recommended under uncertainty gating does not differ from expert recommended safety protocols on sparse or ambiguous complaints.
  - *Alternative Hypothesis ($H_{3,1}$)*: Uncertainty-gated decisions exhibit a statistically significant association with expert safety recommendations on ambiguous complaints.
  - *Statistical Test*: Fisher's exact test on contingency tables ($\alpha = 0.05$).

---

## 3. Inter-Rater Reliability (IRR) Protocols

Before synthesizing the expert reference gold standard, the consistency and agreement across the three independent expert reviewers (`EXPERT_01`, `EXPERT_02`, `EXPERT_03`) will be rigorously calculated.

### A. Ordinal Priority Tiers (`URGENT`, `HIGH`, `STANDARD`, `ROUTINE`)
1. **Pairwise Agreement**:
   - **Quadratically Weighted Cohen's Kappa ($\kappa_w$)** computed across all three pairwise reviewer combinations:
     $$\kappa_w = 1 - \frac{\sum_{i=1}^k \sum_{j=1}^k w_{ij} O_{ij}}{\sum_{i=1}^k \sum_{j=1}^k w_{ij} E_{ij}}, \quad w_{ij} = \frac{(i - j)^2}{(k - 1)^2}$$
   - Quadratic weights penalize distant disagreements (e.g., `URGENT` vs `ROUTINE`) much more heavily than adjacent disagreements (e.g., `URGENT` vs `HIGH`).
   - Linearly weighted Cohen's Kappa ($w_{ij} = |i - j| / (k - 1)$) will also be reported for comparison.
2. **Multi-Rater Agreement**:
   - **Fleiss' Generalized Kappa ($\kappa$)** treating the 4 priority tiers as categorical ratings.
   - **Kendall's Coefficient of Concordance ($W$)** treating priority tiers as ordinal ranks across all 59 complaints:
     $$W = \frac{12 \sum_{i=1}^N (R_i - \bar{R})^2}{m^2 (N^3 - N)}$$
     where $m = 3$ raters, $N = 59$ complaints, $R_i$ is the sum of ranks for case $i$, and $\bar{R} = m(N+1)/2$.

### B. Continuous Priority Scores ($0 - 100$)
1. **Single-Rater Absolute Reliability**:
   - **Intraclass Correlation Coefficient ($\text{ICC}(2,1)$)** using a two-way random-effects model, absolute agreement, single rater:
     $$\text{ICC}(2,1) = \frac{\text{BMS} - \text{EMS}}{\text{BMS} + (k - 1)\text{EMS} + \frac{k}{N}(\text{JMS} - \text{EMS})}$$
     where $\text{BMS}$ is Between-Subjects Mean Square, $\text{JMS}$ is Between-Judges Mean Square, $\text{EMS}$ is Error Mean Square, $k=3$, $N=59$.
2. **Aggregated Rater Reliability**:
   - **$\text{ICC}(2,k)$** assessing the reliability of the 3-expert mean/median score.

### C. Safety Action & Pairwise Duplicate Relationships
- **Fleiss' Generalized Kappa ($\kappa$)** evaluated on:
  - Safety Actions (`NO_IMMEDIATE_ACTION`, `ROUTINE_MAINTENANCE`, `PRIORITY_MAINTENANCE`, `IMMEDIATE_INSPECTION`, `EMERGENCY_RESPONSE`).
  - Pairwise Duplicate Relationships (`ACTIONABLE_DUPLICATE`, `POSSIBLE_DUPLICATE`, `NOT_DUPLICATE`, `INSUFFICIENT_INFORMATION`).

---

## 4. Reference Benchmark Construction (Gold Standard Synthesis)

The consolidated reference benchmark will be synthesized algorithmically using pre-specified consensus rules:

1. **Unanimous Consensus ($3 / 3$ Agreement)**:
   - If all three experts assign the identical priority tier or duplicate relationship, that category is established directly as the Gold Standard label.
2. **Majority Consensus ($2 / 3$ Agreement)**:
   - If two experts agree and one dissents, the majority category is established as the Gold Standard label. The dissenting rating is retained in raw audit records.
3. **Three-Way Split ($1 / 1 / 1$ Disagreement)**:
   - If all three experts assign different tiers (e.g., Expert 1: `URGENT`, Expert 2: `HIGH`, Expert 3: `STANDARD`), the case is marked as `adjudication_required: true`.
   - **No Automated Guessing**: The algorithm will never arbitrarily select one tier. These cases must be resolved through a formal, documented facility engineering adjudication session.
4. **Continuous Urgency Score Gold Standard**:
   - Calculated as the **median** of the three independent scores ($0 - 100$) to minimize vulnerability to single-expert score calibration offsets. The interquartile range (IQR) and mean will also be archived.

---

## 5. Model vs. Expert Evaluation Protocol

### A. SynapseOS Maintenance Priority Index (MPI) vs. Expert Reference
The production MPI algorithm evaluates complaints on a 0–100 continuous index mapped into operational priority tiers (`URGENT`, `HIGH`, `STANDARD`, `ROUTINE`).
1. **Continuous Rank Alignment**:
   - Spearman rank correlation ($\rho_{\text{MPI, Expert}}$) and Kendall's $\tau_b$.
   - Mean Absolute Error (MAE) and Root Mean Squared Error (RMSE) against median expert scores.
2. **Categorical Tier Concordance**:
   - Confusion matrix ($4 \times 4$).
   - Overall Accuracy and Macro-averaged $F_1$ score.
   - Quadratically Weighted Cohen's Kappa ($\kappa_w$) between MPI tier and Expert Gold tier.
   - Top-1 and Top-2 Tier Concordance (percentage of cases where MPI tier matches or is within $\pm 1$ tier of expert consensus).

### B. Gemini Language Model vs. Expert Reference
- In production SynapseOS, Gemini 1.5 Flash provides initial triage severity (`Urgent`, `High`, `Medium`, `Low`).
- **Valid Mapping Rule**: If valid, authenticated offline Gemini predictions are supplied, they will be mapped directly to priority tiers (`Urgent` $\rightarrow$ `URGENT`, `High` $\rightarrow$ `HIGH`, `Medium` $\rightarrow$ `STANDARD`, `Low` $\rightarrow$ `ROUTINE`).
- **Missing / Incompatible Data Rule**: If offline Gemini prediction artifacts are missing on disk, the analysis framework will **NOT** manufacture synthetic outputs. It will report:
  `"Gemini baseline evaluation: Not estimable from available fields (no local offline prediction artifact present; production model is invoked dynamically at submission time)."`

### C. Paired Non-Parametric Bootstrap Comparison
When both MPI and Gemini ratings are available for the identical set of $N=59$ complaints against the same expert gold standard:
- Because the evaluations are conducted on the exact same complaints, MPI and Gemini performance metrics are **dependent/paired variables**. An independent-sample Fisher $z$-test is mathematically invalid.
- We implement **paired non-parametric bootstrap resampling** ($B = 10,000$ iterations, seed = `42`):
  1. For iteration $b = 1, \dots, B$:
     - Sample $N=59$ cases with replacement.
     - Compute $\rho_{\text{MPI}}^{(b)} = \text{Spearman}(\text{MPI}^{(b)}, \text{Gold}^{(b)})$.
     - Compute $\rho_{\text{Gemini}}^{(b)} = \text{Spearman}(\text{Gemini}^{(b)}, \text{Gold}^{(b)})$.
     - Compute paired difference: $\Delta \rho^{(b)} = \rho_{\text{MPI}}^{(b)} - \rho_{\text{Gemini}}^{(b)}$.
  2. Compute 95% bootstrap percentile confidence intervals $[\Delta \rho_{0.025}, \Delta \rho_{0.975}]$.
  3. Compute two-sided empirical $p$-value:
     $$p = 2 \cdot \min\left( \frac{1}{B}\sum_{b=1}^B \mathbb{I}(\Delta \rho^{(b)} \le 0), \frac{1}{B}\sum_{b=1}^B \mathbb{I}(\Delta \rho^{(b)} \ge 0) \right)$$
- If the 95% CI of $\Delta \rho$ encompasses 0, neither model can be declared superior.

---

## 6. Pairwise Duplicate Evaluation & Stratified Sampling Weights

### A. Preservation of Full Taxonomy
The analysis preserves all four expert duplicate categories:
1. `ACTIONABLE_DUPLICATE`: Same physical defect/fixture; merge into single work order.
2. `POSSIBLE_DUPLICATE`: Overlapping symptoms/location; uncertain if same physical event.
3. `NOT_DUPLICATE`: Clearly distinct equipment, rooms, or issues.
4. `INSUFFICIENT_INFORMATION`: Inadequate details to establish physical identity.

### B. Binary Evaluation Mapping Options
For binary baseline comparison, two pre-specified mapping rules are documented:
- **Strict Policy (Actionable Only)**:
  - Positive: `ACTIONABLE_DUPLICATE`
  - Negative: `POSSIBLE_DUPLICATE`, `NOT_DUPLICATE`, `INSUFFICIENT_INFORMATION`
- **Broad Policy (Incident Group Clustering)**:
  - Positive: `ACTIONABLE_DUPLICATE` + `POSSIBLE_DUPLICATE`
  - Negative: `NOT_DUPLICATE`, `INSUFFICIENT_INFORMATION`

### C. Stratified Sampling Weights (Horvitz-Thompson Estimation)
The 120 pairs represent a candidate-screened stratified sample of the $\binom{59}{2} = 1,711$ pair population:
- **Stratum 1 (Lexical Candidates, Jaccard $\ge 0.20$)**: $N_1 = 68, n_1 = 68 \implies w_1 = 68 / 68 = 1.000$.
- **Stratum 2 (Same-Department Controls)**: $N_2 = 865, n_2 = 26 \implies w_2 = 865 / 26 \approx 33.269$.
- **Stratum 3 (Cross-Department Controls)**: $N_3 = 778, n_3 = 26 \implies w_3 = 778 / 26 \approx 29.923$.

**CRITICAL MANDATE**:
Raw sample precision, recall, and $F_1$ calculated on the 120 sampled pairs reflect an enriched candidate pool and **MUST NOT** be reported as population-level performance without sampling weights.

Population estimates are computed using Horvitz-Thompson weighted totals:
$$\hat{\text{TP}} = \sum_{h=1}^3 w_h \text{TP}_h, \quad \hat{\text{FP}} = \sum_{h=1}^3 w_h \text{FP}_h, \quad \hat{\text{FN}} = \sum_{h=1}^3 w_h \text{FN}_h, \quad \hat{\text{TN}} = \sum_{h=1}^3 w_h \text{TN}_h$$
$$\text{Precision}_{\text{pop}} = \frac{\hat{\text{TP}}}{\hat{\text{TP}} + \hat{\text{FP}}}, \quad \text{Recall}_{\text{pop}} = \frac{\hat{\text{TP}}}{\hat{\text{TP}} + \hat{\text{FN}}}, \quad F_{1,\text{pop}} = \frac{2 \cdot \text{Precision}_{\text{pop}} \cdot \text{Recall}_{\text{pop}}}{\text{Precision}_{\text{pop}} + \text{Recall}_{\text{pop}}}$$

Both raw sample metrics and weighted population estimates will be reported side-by-side with explicit disclosures.

---

## 7. Missing Data and Non-Response Handling

1. **Incomplete Submissions**: If a reviewer leaves individual fields `null` or unpopulated:
   - The analysis script will count and log all missing items explicitly.
   - Missing responses will **never** be silently treated as disagreements or imputed as negative classes.
2. **Case-Level Pairwise Deletion**: For multi-rater agreement metrics (Fleiss' $\kappa$, ICC), only cases with complete observations across all 3 raters will be included, with sample size $N_{\text{valid}}$ reported.
3. **Empty Input Directory**: If the incoming submissions directory contains zero completed files, the script terminates immediately with a success validation code and zero generated result files.

---

## 8. Anti-Circularity & Data Leakage Protections

To prevent methodological circularity:
1. **Source Dataset Fields Prohibited as Expert Ground Truth**:
   - `Complaint_Group_ID`
   - `Severity`
   - `Category`
   - `Primary_Department`
   - `Responsible_Departments`
   - `Aspects`
2. **Algorithm Outputs Prohibited as Expert Ground Truth**:
   - MPI priority tiers and scores
   - Gemini severity classes
   - YOLO detection counts
   - Sensor fusion vectors
3. Expert ground truth is synthesized **strictly and exclusively** from the verified human reviewer submissions.

---

## 9. Computational Reproducibility & Audit Trail Logging

Every execution of the analysis framework automatically generates a cryptographic provenance record containing:
- Pipeline software version (`synapseos_expert_analysis_v1.0`).
- Execution timestamp (UTC).
- SHA-256 checksums of all input submission files.
- Random seeds used for bootstrapping (`seed = 42`).
- Total number of cases, valid cases, and missing response counts.
- Full traceback of consensus synthesis rules applied.
