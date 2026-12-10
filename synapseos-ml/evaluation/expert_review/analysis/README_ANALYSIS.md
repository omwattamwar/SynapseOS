# SYNAPSEOS — PRE-REGISTERED STATISTICAL ANALYSIS FRAMEWORK (PHASE 9F)

This directory contains the reproducible, offline statistical analysis framework designed to process and evaluate human expert annotations once they are formally collected.

---

## 1. Directory Structure

```
synapseos-ml/evaluation/expert_review/analysis/
├── analysis_plan.md           # Formal pre-registered statistical analysis protocol
├── run_expert_analysis.py     # Main statistical execution script
├── test_expert_analysis.py    # Unit tests validating all 10 analytical conditions
├── incoming_submissions/      # Directory where completed expert packets are deposited
└── README_ANALYSIS.md         # Operational documentation (this file)
```

---

## 2. Research Governance & Blinding Rules

1. **Pre-Registration Freeze**:
   The analytical metrics, consensus thresholds, IRR procedures, and sampling weights documented in [`analysis_plan.md`](file:///d:/Downloads%20D/EDI_Sem5/EDI_Sem5/synapseos-ml/evaluation/expert_review/analysis/analysis_plan.md) are frozen prior to data collection to eliminate post-hoc outcome selection.
2. **Zero Result Fabrication**:
   If [`incoming_submissions/`](file:///d:/Downloads%20D/EDI_Sem5/EDI_Sem5/synapseos-ml/evaluation/expert_review/analysis/incoming_submissions) is empty, the analysis pipeline automatically exits with:
   `"No expert annotations available. Analysis framework validated successfully; no empirical expert results generated."`
   It strictly prohibits creating artificial output files or inventing numbers.
3. **Data Leakage & Circularity Protections**:
   The analysis script will never use source dataset labels (`Complaint_Group_ID`, `Severity`, `Category`, `Primary_Department`) or model outputs as expert ground truth. Reference labels are synthesized exclusively from human reviewer inputs.

---

## 3. How to Run the Analysis Pipeline

### A. Validating the Framework (Dry Run)
To verify framework readiness before any human expert data is received:
```powershell
python synapseos-ml/evaluation/expert_review/analysis/run_expert_analysis.py
```
*Expected Output*: Confirms zero annotations detected and exits cleanly without writing result files.

### B. Running Automated Verification Tests
To run all 10 pre-registered unit tests:
```powershell
python -m unittest synapseos-ml/evaluation/expert_review/analysis/test_expert_analysis.py
```
*Expected Output*: `Ran 10 tests in ... OK`.

### C. Executing Full Analysis (After Data Collection)
Once completed reviewer packets (e.g., `EXPERT_01_case_packets.json`, `EXPERT_02_...`, `EXPERT_03_...`) are placed into `incoming_submissions/`:
```powershell
python synapseos-ml/evaluation/expert_review/analysis/run_expert_analysis.py --submissions-dir synapseos-ml/evaluation/expert_review/analysis/incoming_submissions
```
This will:
1. Validate cryptographic hashes of incoming submissions.
2. Calculate multi-rater Inter-Rater Reliability (Fleiss' $\kappa$, Cohen's Quadratic Weighted $\kappa_w$, Kendall's $W$, $\text{ICC}(2,1)$, $\text{ICC}(2,k)$).
3. Synthesize the reference gold standard (Unanimous, Majority, Split/Adjudication).
4. Evaluate the frozen SynapseOS Maintenance Priority Index (MPI) against the gold standard.
5. Perform paired non-parametric bootstrapping ($B = 10,000$, seed `42`) to compare model associations.
6. Evaluate duplicate detection with Horvitz-Thompson sampling weights ($w_1 = 1.0, w_2 = 33.27, w_3 = 29.92$) and log the mandatory sampling caveat.
7. Save full evaluation results to `synapseos-ml/evaluation/expert_review/analysis/results/`.

---

## 4. Sampling Warning for Pairwise Duplicate Metrics

Per the pre-registered analysis plan:
> *"The 120 pairwise annotations constitute a candidate-screened stratified sample of the 1,711 possible complaint pairs. Raw sample precision/recall must not be interpreted as exhaustive population estimates without accounting for sampling design."*

Both raw candidate-sample metrics and Horvitz-Thompson weighted population estimates are produced side-by-side in all final reporting.
