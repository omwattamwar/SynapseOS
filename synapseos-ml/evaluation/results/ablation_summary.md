# SynapseOS — Phase 9A Ablation Study Summary Report

> **Research Notice**: Measured on a curated benchmark of 60 offline evaluation scenarios. Reference annotations are researcher-authored annotations for reproducibility, not independent expert ground truth. No external network APIs, real-world prevalence, or physical telemetry are claimed.

## 1. Condition Comparison Matrix

| Condition | Mean Score | Median | URGENT | HIGH | STANDARD | ROUTINE | Mean Latency | Provenance Rate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **TEXT_ONLY** | 35.0 | 40.0 | 0 | 16 | 17 | 27 | 0.002 ms | 0% |
| **MULTIMODAL** | 38.75 | 45.0 | 0 | 17 | 16 | 27 | 0.002 ms | 0% |
| **FUSION** | 36.25 | 45.0 | 0 | 16 | 16 | 28 | 0.004 ms | 0% |
| **SYNAPSEOS_FULL** | 41.5 | 40.0 | 5 | 17 | 14 | 24 | 0.013 ms | 100% |

## 2. Benchmark Category Differentiation (Condition D: SynapseOS Full)

| Scenario Category | Mean Score | Predominant State | Predominant Evidence Status | URGENT | HIGH | STANDARD | ROUTINE |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| **Standard** | 32.67 | `NEW_ISSUE` | `PARTIALLY_SUFFICIENT` | 0 | 3 | 5 | 7 |
| **Recurring** | 63.33 | `RECURRING_ISSUE` | `SUFFICIENT` | 5 | 4 | 3 | 3 |
| **Degraded** | 19.33 | `NEW_ISSUE` | `CONFLICTING` | 0 | 1 | 1 | 13 |
| **Conflicting** | 50.67 | `NEW_ISSUE` | `PARTIALLY_SUFFICIENT` | 0 | 9 | 5 | 1 |

## 3. Duplicate & History Awareness (Condition D vs Reference Annotations)

- **True Positives (Duplicate/Existing correctly flagged)**: 3
- **False Positives**: 0
- **False Negatives**: 0
- **True Negatives**: 57
- **Measured Precision**: 1.0
- **Measured Recall**: 1.0
- **Measured F1-Score**: 1.0

## 4. Key Experimental Observations

1. **State Differentiation**: Under unimodal baselines (Conditions A & B), all incidents receive identical priority logic regardless of prior room repair history. Condition D successfully differentiates recurring and reopened issues from fresh incidents, appropriately elevating chronic failure priorities.
2. **Evidence-Bounded Restraint**: In conflicting-evidence scenarios, Condition D correctly triggers `CONFLICTING` status and preserves human review requirements, whereas Baseline A/B generates high confidence without visual cross-verification.
3. **Computational Efficiency**: Mean execution latency for the full 5-stage deterministic pipeline remained well under 1 millisecond per evaluation on local execution.
