# SynapseOS — Double-Blind Expert Annotation Protocol
**Document Version:** 1.1.0 (Methodology Correction Patch)  
**Target Evaluation Set:** University Campus Infrastructure Incident Reports ($N = 59$)  
**Protocol Status:** Formal Design (Pre-Execution — No Active Annotations)

---

## 1. Overview and Scientific Objective

This protocol specifies the methodology for collecting **independent, double-blind human expert ground truth** to evaluate automated campus facilities decision-support systems.

The protocol separates and standardizes two distinct evaluation tasks:
1. **Per-Case Operational Triage**: Priority tiering, continuous score estimation, safety-action protocols, and uncertainty gating.
2. **Pairwise Duplicate Discrimination**: Dedicated pairwise evaluation of duplicate incident relationships to benchmark work order consolidation baselines.

---

## 2. Reviewer Profile and Independence Requirements

### 2.1 Reviewer Qualifications
Annotations must be performed by a panel of **three (3) independent reviewers with professional facilities-management, campus-maintenance, building-maintenance, or equivalent infrastructure-operations experience**.

If formal certifications are reported (e.g., IFMA Facility Management Professional, APPA Educational Facilities Professional, or professional engineering licensure), they will be documented as descriptive reviewer background. Specific certification is not an exclusionary barrier if verifiable operational facilities experience is demonstrated.

### 2.2 Strict Blinding and Independence Rules
1. **Independent Assessment**: Reviewers must perform all evaluations independently without consulting each other, discussing cases, or comparing responses during the review phase.
2. **Zero Model Exposure**: Reviewers must **never** be shown SynapseOS priority scores, AI predictions, Gemini reasoning text, YOLO detection labels, SetFit classifications, SLA deadlines, or existing cluster group IDs.
3. **Zero Demographic/Student Context**: Reviewers must **not** be shown individual student identifiers, student gender, student semester levels, or student contact information to eliminate implicit demographic or social bias.
4. **Pre-Frozen Independence**: Once an expert submits their completed annotation packet, raw responses are cryptographically frozen (SHA-256 hash) before any cross-reviewer comparison or adjudication begins.

---

## 3. Case Presentation: Data Separation

To ensure absolute blinding while preserving the operational context needed for facilities decision-making, the 59 complaint records are partitioned as follows:

| Field Category | Specific Fields | Reviewer Visibility | Rationale |
|:---|:---|:---:|:---|
| **A. Visible Case Fields** | `case_id`<br>`complaint_description`<br>`timestamp` | **VISIBLE** | Essential operational context: anonymized case index, raw text description of the physical defect, and incident reporting time (gives time of day/season context). |
| **B. Strictly Hidden Labels** | `Severity`<br>`Complaint_Group_ID`<br>`Primary_Department`<br>`Responsible_Departments`<br>`Aspects`<br>`Category` | **HIDDEN** | Must be hidden to prevent label anchoring. Exposing pre-existing severity or coarse category tags ("Academic" vs "Infrastructure") introduces severe cognitive priming bias. Reviewers must categorize and prioritize based strictly on raw text. |
| **C. Hidden AI Artifacts** | `ai_severity`<br>`ai_detected_object`<br>`ai_reasoning`<br>`evidence_fusion`<br>`state_reconciliation`<br>`uncertainty_assessment`<br>`sla_predicted_days`<br>`mpi_score` | **HIDDEN** | Core research integrity requirement: zero exposure to any model predictions, automated scores, or algorithmic rationales. |
| **D. Suppressed Student Metadata** | `ID` (student sequence)<br>`Gender`<br>`Semester`<br>`Student_Dept` | **SUPPRESSED** | Prevents demographic and status bias. Unnecessary for evaluating physical facility conditions. |
| **E. Unavailable Fields (Documented)** | Photographs/camera images<br>Specific room numbers/coordinates<br>Building repair history | **UNAVAILABLE** | Not present in the student test dataset; reviewers are instructed to evaluate based strictly on available textual evidence. |

---

## 4. Annotation Structure & Rubrics

The annotation protocol consists of two distinct evaluation tasks governed by `expert_annotation_schema.json`:

### 4.1 Task 1: Per-Case Operational Triage ($N = 59$ Cases)

For each individual complaint, the reviewer provides:

#### A. Priority Tier (`expert_priority_tier`) — Primary Categorical Judgment
- **`URGENT`**: Immediate life-safety hazard, active catastrophic damage to physical plant, or total disruption of a critical campus facility (e.g., exposed sparking high-voltage electrical wires, high-pressure water pipe burst, collapsed structural elements).
- **`HIGH`**: Severe functional failure impairing primary academic or research activities, or issue with rapid degradation risk if unattended (e.g., AC complete failure in full lecture hall, complete laboratory computer network outage, door lock failure in secure document storage).
- **`STANDARD`**: Noticeable physical defect or equipment failure requiring technician repair within regular operating hours, but posing no immediate safety risk (e.g., wobbly/broken chair leg, flickering fluorescent light, slow sink drain).
- **`ROUTINE`**: Minor cosmetic, non-functional, or preventive maintenance item with negligible operational disruption (e.g., small scuff on wall, minor whiteboard mounting adjustment).

#### B. Priority Score Estimate (`expert_priority_score_estimate`) — Secondary Continuous Estimate
An integer estimate from **0 to 100**:
- `80 – 100`: Urgent / Emergency
- `60 – 79`: High Priority
- `40 – 59`: Standard Maintenance
- `0 – 39`: Routine / Cosmetic  
*Explicit Reviewer Instruction*: Priority Tier is the primary categorical judgment. The 0–100 score is an intuitive continuous estimate. Reviewers must **not** attempt to reverse-engineer any automated formula; evaluations must reflect independent professional judgment.

#### C. Safety Action Protocol (`safety_action`)
- **`EMERGENCY_RESPONSE`**: Immediate emergency dispatch (< 1 hour), isolate power/water main, cordon off hazard zone.
- **`IMMEDIATE_INSPECTION`**: Same-day on-site inspection by lead technician to assess structural/electrical hazard before repairs.
- **`PRIORITY_MAINTENANCE`**: Standard work order assigned with priority completion window (24–48 hours).
- **`ROUTINE_MAINTENANCE`**: Standard work order entered into routine maintenance queue.
- **`NO_IMMEDIATE_ACTION`**: Informational report, non-actionable comment, or requires administrative/academic policy review rather than facilities engineering intervention.

#### D. Reviewer Confidence & Rationale
- **`confidence`**: `LOW`, `MEDIUM`, or `HIGH` (subjective confidence based solely on available text).
- **`rationale`**: Minimum 10 characters explaining the engineering rationale behind the triage choice.

---

### 4.2 Task 2: Dedicated Pairwise Duplicate Evaluation

Because duplicate detection is fundamentally a pairwise relation between two distinct reports, it is evaluated through dedicated pairwise comparisons rather than single-case annotations.

For $N = 59$ complaints, there are $\binom{59}{2} = 1,711$ possible unordered pairs.

#### A. Pairwise Relationship (`duplicate_relationship`)
For a presented pair (`case_a`, `case_b` where `case_a < case_b`):
- **`ACTIONABLE_DUPLICATE`**: Both complaints describe the identical physical incident/defect at the exact same campus location and should be merged into a single work order to prevent redundant technician dispatch.
- **`POSSIBLE_DUPLICATE`**: Reports describe highly similar symptoms or overlapping locations, but the text is insufficient to verify whether they represent the same physical failure or separate concurrent instances.
- **`NOT_DUPLICATE`**: Clearly distinct physical incidents, different equipment, or separate occurrences.
- **`INSUFFICIENT_INFORMATION`**: Available descriptions lack essential spatial or technical details required to make any defensible duplication assessment. Reviewers must select this option rather than guessing when text is uninformative.

#### B. Pairwise Sampling Strategy vs. Full Census
Reviewing all 1,711 pairs requires approximately 14 hours per reviewer ($3 \times 14 = 42$ person-hours). The protocol defines two valid options:

1. **Option 1 — Complete Census (All 1,711 Pairs)**:
   - *Procedure*: All pairs are reviewed by all three experts.
   - *Statistical Consequence*: Zero sampling variance on the pair population; exhaustively evaluates true negatives ($TN$).
2. **Option 2 — Candidate-Screened Stratified Sampling Protocol (Recommended if Reviewer Time is Constrained)**:
   - *Stratum 1 (High-Probability Candidates)*: All pairs with token Jaccard similarity $\ge 0.20$ (approx. 60–80 pairs).
   - *Stratum 2 (Within-Domain Controls)*: A random sample of 80 pairs sharing broad domain keywords but Jaccard $< 0.20$.
   - *Stratum 3 (Null Reference Controls)*: A random sample of 60 cross-domain pairs (Jaccard $< 0.10$).
   - *Total Sample*: Approximately 200–220 pairs per reviewer (~1.5–2 hours review).
   - *Statistical Consequence*: Dramatically reduces reviewer burden while preserving high power on true duplicate boundaries. Pairs outside the candidate stratum are imputed as `NOT_DUPLICATE` weighted by the zero-error rate confirmed on Stratum 3 controls; sampling weights must be applied when reporting population-level precision and recall.

---

## 5. Reviewer Workflow and Data Collection Protocol

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    DOUBLE-BLIND REVIEW PROCESS PHASES                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  PHASE 1: Reviewer Briefing & Calibration                                   │
│  • Present rubric definitions and 3 practice examples (not in test set).     │
│  • Emphasize that Tier is primary, score estimate is secondary.             │
│  • Emphasize proper use of INSUFFICIENT_INFORMATION for ambiguous pairs.    │
├─────────────────────────────────────────────────────────────────────────────┤
│  PHASE 2: Independent Blind Review ($N = 59$ Cases + Pairwise Set)          │
│  • Reviewers receive randomized, blinded case packets.                      │
│  • Reviewers independently complete forms and submit JSON response packets. │
│  • Raw packets are cryptographically frozen (SHA-256) upon collection.      │
├─────────────────────────────────────────────────────────────────────────────┤
│  PHASE 3: Inter-Rater Reliability Computation                               │
│  • Compute weighted Cohen's Kappa (pairwise), Fleiss' Kappa, and ICC(2,1).  │
│  • Identify cases with unanimous consensus, majority, or complete split.    │
├─────────────────────────────────────────────────────────────────────────────┤
│  PHASE 4: Formal Adjudication (for Split Cases Only)                        │
│  • Reviewers meet for formal adjudication ONLY on 1-1-1 three-way splits.   │
│  • Original independent ratings are permanently preserved in raw logs.      │
│  • Consensus entries marked as `adjudicated: true`.                         │
│  • SynapseOS outputs are strictly excluded from the adjudication room.     │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Inter-Rater Reliability Statistics

1. **Ordinal Priority Tiers (`URGENT`, `HIGH`, `STANDARD`, `ROUTINE`)**:
   - **Primary Statistic**: **Quadratically Weighted Cohen’s Kappa ($\kappa_w$)** calculated pairwise across all three rater combinations:
     $$\kappa_w = 1 - \frac{\sum w_{ij} O_{ij}}{\sum w_{ij} E_{ij}}, \quad w_{ij} = \frac{(i - j)^2}{(k - 1)^2}$$
     Reported with 95% bootstrap confidence intervals (1,000 resamples).
   - **Multi-Rater Statistic**: **Fleiss’ Generalized Kappa ($\kappa$)** treating tiers as categorical, and **Kendall’s Coefficient of Concordance ($W$)** treating tiers as ordinal ranks.
2. **Continuous Priority Score ($0 - 100$)**:
   - **Primary Statistic**: **Intraclass Correlation Coefficient (ICC(2,1))** — two-way random-effects model, absolute agreement, single rater.
   - **Aggregate Reliability**: **ICC(2,k)** assessing reliability of the 3-expert mean.
3. **Safety Action & Pairwise Duplicate Judgments (Nominal)**:
   - **Primary Statistic**: **Fleiss’ Generalized Kappa ($\kappa$)** across all 3 raters.

---

## 7. Gold-Standard Synthesis Procedure

The consolidated **Reference Benchmark** will be synthesized algorithmically from raw review logs without developer intervention:

1. **Categorical Labels (`expert_priority_tier`, `safety_action`)**:
   - **Unanimous Agreement (3/3)**: Assigned directly as the Reference Label.
   - **Majority Agreement (2/3)**: The majority rating is assigned as the Reference Label.
   - **Complete Split (1/1/1)**: Referred to the Phase 4 Joint Adjudication Conference. The adjudicated verdict is assigned as the Reference Label with metadata tag `adjudicated: true`.
2. **Continuous Score (`expert_priority_score_estimate`)**:
   - All three raw scores are permanently retained.
   - The **Median** score is reported as the primary reference priority score (robust against rater skew/outliers).
3. **Pairwise Duplicate Gold Standard**:
   - All three expert pairwise judgments are permanently retained in raw logs.
   - Unanimous (3/3) and majority (2/3) pairwise classifications are assigned as the Reference Pairwise Label.
   - 1/1/1 splits are referred to adjudication.
4. **Exclusion of SynapseOS from Adjudication**:
   - **SynapseOS model outputs, scores, and rules must NEVER be accessible during adjudication.** Adjudication is strictly a human expert consensus process.

---

## 8. SynapseOS Comparative Hypotheses (Post-Annotation Evaluation)

Once independent expert ground truth is frozen, the following precise, non-directional hypotheses will be evaluated:

* **Hypothesis 1 ($H_1$) — Priority Tier Alignment**:
  - *Research Question*: Does the SynapseOS Maintenance Priority Index (MPI) exhibit higher rank concordance with expert gold-standard priority tiers than raw Gemini severity?
  - *Independent Variable*: Triage Model (Gemini Severity Baseline vs. SynapseOS MPI).
  - *Dependent Variable*: Rank concordance ($\kappa_w$, Spearman $\rho$) against Expert Gold Standard Tiers.
  - *Statistical Procedure*: Because model and baseline predictions are evaluated on the exact same complaints, correlations are paired/dependent. The comparison will use a **paired bootstrap confidence interval for the difference in rank correlation ($\Delta \rho = \rho_{\text{MPI}} - \rho_{\text{Gemini}}$)**, with the exact paired procedure pre-specified before inspecting evaluation results.
* **Hypothesis 2-A ($H_{2A}$) — Text-Only Duplicate Baseline Evaluation**:
  - *Research Question*: Does token Jaccard similarity ($\ge 0.50$) improve pairwise duplicate recall over exact string matching against expert pairwise duplicate ground truth?
  - *Independent Variable*: Deduplication Method (Exact Text Match vs. Token Jaccard Overlap).
  - *Dependent Variable*: Pairwise Duplicate Recall and False Discovery Rate ($FDR$).
  - *Statistical Test*: McNemar’s paired test on discordant pair classifications.
* **Hypothesis 2-B ($H_{2B}$) — Contextual State Reconciliation (Formal Scope Boundary)**:
  - *Explicit Condition*: Full SynapseOS `StateReconciliationService` evaluates incident recurrence, reopened status, and active duplication using **campus room/location IDs, past maintenance histories, ticket statuses, and temporal context**.
  - *Scope Limitation*: Because `university_students_complaints_test.csv` contains only raw student text and lacks room-level spatial identifiers and historical repair logs, **$H_{2B}$ CANNOT be evaluated on this dataset**. Evaluating $H_{2B}$ is strictly deferred to future campus deployments containing complete spatial-temporal records.
* **Hypothesis 3 ($H_3$) — Safety Action Restraint**:
  - *Research Question*: Does uncertainty gating alter safety-action recommendations on sparse or ambiguous reports where experts recommend `IMMEDIATE_INSPECTION`?
  - *Independent Variable*: Presence of Uncertainty Gating.
  - *Dependent Variable*: Proportion of safety directives triggered on low-evidence cases.
  - *Statistical Test*: Fisher’s Exact Test on contingency tables ($\alpha = 0.05$).

---

## 9. Sample Size ($N = 59$) Scope and Scientific Limitations

$N = 59$ real student complaints is suitable for exploratory agreement and comparative baseline evaluation, but statistical precision is subject to distinct boundaries:

1. **Overall Exploratory Evaluation**:
   - $N = 59$ complaints is sufficient to establish initial exploratory inter-rater agreement (Fleiss' $\kappa$, ICC) and to benchmark distributional alignment between human facility managers and automated priority tiers.
2. **Rare-Category Limitations**:
   - Subgroup precision is severely constrained for rare administrative categories present in the test split (`Administrative` $N=3$, `Finance` $N=4$, `Elevator` $N=2$). Statistical inferences cannot be reliably drawn for these individual sub-classes.
3. **Pairwise Duplicate Sample Size**:
   - For pairwise analysis, $N = 59$ yields $\binom{59}{2} = 1,711$ candidate pairs, providing ample pair volume for evaluating binary duplicate discrimination baselines, though candidate pairs are clustered across 33 underlying incident groups.
4. **Requirement for Larger Datasets**:
   - Definitive multi-variable regression modeling, seasonal failure pattern analysis, and sub-category-specific validation strictly require larger multi-building datasets ($N \ge 300 - 500$) collected across multiple academic terms.

---

## 10. Privacy, Ethics, and Institutional Guidelines

1. **De-Identification Status**: Automated inspection of all 59 records in `university_students_complaints_test.csv` confirmed zero student names, email addresses, phone numbers, or student ID numbers.
2. **Demographic Suppression**: Reviewer packets must permanently omit student gender, semester level, and internal ID sequence numbers.
3. **Institutional Compliance Requirement**:
   - Prior to distributing complaint packets to external reviewers outside the institution, institutional research compliance and ethics requirements must be verified (e.g., verifying whether secondary analysis of de-identified educational survey complaints meets institutional criteria for IRB exemption).
   - **This protocol does NOT claim that institutional ethics approval has already been granted.** Compliance verification is an explicit prerequisite before reviewer packets are dispatched.

---

*(Protocol design complete and corrected. No expert annotations have been generated. Phase 1–9C remain frozen.)*
