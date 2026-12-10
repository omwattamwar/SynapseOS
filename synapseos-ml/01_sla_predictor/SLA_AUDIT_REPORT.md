# SYNAPSEOS — SLA PREDICTOR ARCHITECTURAL & DATASET AUDIT REPORT

**Audit Date**: October 2, 2026  
**Auditor**: ML Systems Integrity & Research Audit Team  
**Scope**: `synapseos-ml/01_sla_predictor/`, Production Endpoint `POST /predict-sla` (`synapseos-ml/api/app.py`), and Frontend Caller (`synapseos-app/src/app/dashboard/raise-complaint/actions.ts`)  
**Audit Purpose**: Evaluate model validity, data provenance, target leakage, production schema alignment, and empirical research suitability.  

---

## 1. Executive Summary

This audit provides a comprehensive, rigorous investigation of the existing XGBoost SLA predictor within SynapseOS. The audit examined the saved model artifact (`sla_model.pkl`), feature schema (`feature_names.pkl`), metadata (`model_metadata.pkl`), training scripts, datasets (`synthetic_training_data.csv` and `training_data.csv`), and the live production inference pipeline.

### Key Audit Findings:
1. **Model Provenance & Circularity**: The deployed production model (`artifacts/sla_model.pkl`) was trained on `synthetic_training_data.csv` ($N = 50,000$). The target variable `sla_duration_days` was synthesized using an explicit multiplicative arithmetic formula with 15% Gaussian noise. The reported test $R^2 = 0.9747$ is entirely circular: XGBoost simply approximated the hardcoded generating equation.
2. **Production Schema Disconnect (Critical Bug)**: The production inference endpoint (`/predict-sla` in `app.py`) accepts raw categorical strings (`category="Pipe Leakage"`, `severity="MEDIUM"`), but tests them directly against 41 one-hot dummy column names (`category_Pipe Leakage`, `severity_MEDIUM`) without applying any one-hot encoding or dummy expansion. Consequently, **all 35 categorical indicator features are defaulted to 0 during every production prediction**.
3. **Constant Prediction in Production**: Because all categorical features are zeroed out, the production model predicts an invariant duration of **~6.69 days (rounded to 6.7 days = 160.8 hours)** for *every single complaint*, regardless of whether it is an emergency pipe leak, critical electrical hazard, or minor cosmetic scratch.
4. **Alternative FMUCD Dataset Contamination**: The secondary historical dataset (`training_data.csv`, $N = 399,407$) contains **215,965 duplicate rows (54.1%)**, exhibits severe post-resolution target leakage (`labor_hours_log`, `material_cost_log`), and represents enterprise facilities work orders spanning up to 321 days rather than rapid-response student incident SLAs.

### Final Classification:
# **CURRENT_DATA_NOT_SUITABLE**
*(The current SLA model and datasets cannot support any empirical research claim of dynamic, data-driven campus maintenance SLA prediction.)*

---

## 2. Current SLA Architecture

The SLA prediction subsystem operates across three layers:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Next.js Server Action)                │
│  src/app/dashboard/raise-complaint/actions.ts                          │
│  • Dispatches raw JSON to http://localhost:5001/predict-sla            │
│  • Payload keys: category, severity, damage_score, emergency_score,   │
│    duplicate_count, room_health_score, building_type, time_of_year,    │
│    is_weekend, technician_workload, department, material               │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ HTTP POST (Raw Strings)
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        BACKEND API (Flask Server)                      │
│  synapseos-ml/api/app.py -> POST /predict-sla                          │
│  • Loads: artifacts/sla_model.pkl & artifacts/feature_names.pkl        │
│  • Logic: df_input = pd.DataFrame([data])                              │
│           for col in expected_features:                                │
│               if col not in df_input.columns: df_input[col] = 0        │
│  • BUG: No one-hot encoding performed! All dummy columns become 0.     │
│  • Output: {"predicted_days": round(max(0.5, pred), 1)}               │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ Returns: {"predicted_days": 6.7}
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        PERSISTENCE & DISPLAY                           │
│  • actions.ts converts: slaHours = predicted_days * 24 (160.8 hrs)     │
│  • Saved to Firestore: sla_predicted_days (6.7)                        │
│  • Rendered in Staff UI: "AI-Predicted SLA: 6.7 days"                  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Dataset Inventory

Two datasets exist in `synapseos-ml/01_sla_predictor/data/`:

| Dataset Attribute | `synthetic_training_data.csv` (Active Deployment) | `training_data.csv` (FMUCD Unplanned Subset) |
| :--- | :--- | :--- |
| **Storage Location** | `synapseos-ml/01_sla_predictor/data/synthetic_training_data.csv` | `synapseos-ml/01_sla_predictor/data/training_data.csv` |
| **Raw Source File** | Generated by `src/generate_synthetic_data.py` | Extracted from `FMUCD_original.zip` (`FMUCD_original.csv`, 1.37 GB) |
| **File Size** | 6.6 MB | 70.7 MB |
| **Row Count** | **50,000** | **399,407** |
| **Column Count** | 13 | 29 |
| **Target Variable** | `sla_duration_days` | `WODuration` (and `log_duration`) |
| **Target Nature** | **100% Synthetic / Formulaic** | Observed historical enterprise work order duration |
| **Missing Values** | **0** (0.0%) | **122** in `cost_per_hour` (division by zero) |
| **Duplicate Rows** | **0** (0.0%) | **215,965** (54.07% duplicate rows!) |
| **Active Production Role**| **Trained current deployed model (`sla_model.pkl`)** | Not deployed; used only in exploratory notebooks |

---

## 4. Target-Variable Audit

### A. Active Target: `sla_duration_days` (`synthetic_training_data.csv`)
* **Generation Formula** (`generate_synthetic_data.py` lines 64–84):
  $$\text{duration} = \text{base} \cdot m_{\text{sev}} \cdot m_{\text{dmg}} \cdot m_{\text{emg}} \cdot m_{\text{dup}} \cdot m_{\text{hlt}} \cdot m_{\text{bld}} \cdot m_{\text{tim}} \cdot m_{\text{wkd}} \cdot m_{\text{wrk}} \cdot m_{\text{dep}} \cdot m_{\text{mat}} \cdot \mathcal{N}(1.0, 0.15)$$
  clipped to $[0.5, 60.0]$ days.
* **Base Durations**:
  Pipe Leakage: 2d, Electrical Fault: 1d, Light Not Working: 3d, Fan/AC Issue: 5d, Wi-Fi Problem: 2d, Lab PC Issue: 3d, Wall Damage: 14d, Ceiling Leak: 7d, Furniture Damage: 10d, Other: 7d.
* **Distribution Summary**:
  - Minimum: `0.50 days` (lower clipping bound)
  - 25th Percentile: `2.96 days`
  - Median (50%): `6.29 days`
  - Mean: `13.79 days`
  - 75th Percentile: `15.50 days`
  - Maximum: `60.00 days` (upper clipping bound)
  - Standard Deviation: `16.79 days`
* **Scientific Assessment**: The target is not an observed operational duration. It is a mathematical multiplication of researcher-defined heuristic weights with a random Gaussian noise term.

### B. Historical Target: `WODuration` (`training_data.csv` from FMUCD)
* **Definition**: Physical completion duration of unplanned facility work orders.
* **Distribution Summary**:
  - Minimum: `1.0 day`
  - 25th Percentile: `5.0 days`
  - Median (50%): `20.0 days`
  - Mean: `51.31 days`
  - 75th Percentile: `65.0 days`
  - Maximum: `321.0 days` (nearly 11 months!)
  - Standard Deviation: `72.05 days`
* **Semantic Incompatibility**: University student complaints (broken whiteboard, projector light, leaking tap) require dispatch within 2 to 48 hours. A target distribution with a mean of 51 days and median of 20 days represents heavy capital building repairs (e.g., roof replacements, HVAC overhauls, structural demolition), completely misaligned with student SLA resolution.

---

## 5. Feature Audit

The deployed model requires **41 one-hot encoded features** (`feature_names.pkl`):

1. **Numerical Features (6)**:
   - `damage_score` (float, 0–100)
   - `emergency_score` (float, 0–100)
   - `duplicate_count` (int, 0–20)
   - `room_health_score` (float, 0–100)
   - `is_weekend` (int, 0 or 1)
   - `technician_workload` (int, 0–15)
2. **Category Indicator Dummies (10)**:
   - `category_Ceiling Leak`, `category_Electrical Fault`, `category_Fan/AC Issue`, `category_Furniture Damage`, `category_Lab PC Issue`, `category_Light Not Working`, `category_Other`, `category_Pipe Leakage`, `category_Wall Damage`, `category_Wi-Fi Problem`
3. **Severity Indicator Dummies (4)**:
   - `severity_CRITICAL`, `severity_HIGH`, `severity_LOW`, `severity_MEDIUM`
4. **Building Type Indicator Dummies (4)**:
   - `building_type_Academic`, `building_type_Administrative`, `building_type_Amenities`, `building_type_Laboratory`
5. **Season / Time of Year Indicator Dummies (4)**:
   - `time_of_year_Monsoon`, `time_of_year_Spring`, `time_of_year_Summer`, `time_of_year_Winter`
6. **Department Indicator Dummies (6)**:
   - `department_Civil`, `department_Electrical`, `department_General`, `department_HVAC`, `department_IT Support`, `department_Plumbing`
7. **Material Indicator Dummies (7)**:
   - `material_concrete`, `material_glass`, `material_metal`, `material_plastic`, `material_unknown`, `material_upholstered`, `material_wooden`

### Feature Importance Analysis in Deployed Model:
The top 10 features by gain in `artifacts/sla_model.pkl` are:
1. `department_IT Support`: **23.00%**
2. `department_Civil`: **12.86%**
3. `material_plastic`: **9.53%**
4. `category_Wall Damage`: **6.13%**
5. `category_Lab PC Issue`: **5.71%**
6. `category_Furniture Damage`: **4.39%**
7. `department_Electrical`: **3.98%**
8. `department_Plumbing`: **3.96%**
9. `category_Pipe Leakage`: **3.28%**
10. `category_Fan/AC Issue`: **3.28%**

*Audit Conclusion*: The top 10 features account for >70% of model predictive power, and **all 10 are categorical dummy variables that are dropped to zero in production**.

---

## 6. Model Audit

Inspection of `synapseos-ml/01_sla_predictor/artifacts/sla_model.pkl`:

* **Model Class**: `xgboost.sklearn.XGBRegressor`
* **XGBoost Hyperparameters**:
  - `objective`: `'reg:squarederror'`
  - `n_estimators`: `500`
  - `max_depth`: `6`
  - `learning_rate`: `0.05`
  - `subsample`: `0.8`
  - `colsample_bytree`: `0.8`
  - `reg_alpha`: `0.1`
  - `reg_lambda`: `1.0`
  - `random_state`: `42`
  - `tree_method`: `'auto'`
* **Training Methodology**:
  - Train/Test Split: 80% train ($N = 40,000$), 20% test ($N = 10,000$), `random_state=42`.
  - 5-Fold Cross Validation evaluated on `X_train`.

---

## 7. Evaluation Audit

Recorded metrics in `artifacts/model_metadata.pkl`:

| Metric | Recorded Value | Evaluation Split |
| :--- | :---: | :--- |
| **Test $R^2$** | **0.9747** | 20% Holdout ($N=10,000$) |
| **Test MAE** | **1.4903 days** | 20% Holdout ($N=10,000$) |
| **Test RMSE** | **2.6802 days** | 20% Holdout ($N=10,000$) |
| **Training Timestamp** | `2026-09-21T13:03:17.105294` | Automated batch training |

### Critical Evaluation Finding:
An $R^2$ of **0.975** in operational maintenance duration prediction is virtually impossible in real-world facilities engineering (where real-world $R^2$ typically ranges from 0.15 to 0.40 due to unobserved technician availability, vendor delays, and supply chain variability). 

Here, $R^2 = 0.975$ is solely an artifact of the fact that the regression target was generated by multiplying the features with known coefficients plus a small 15% noise term. The model evaluated its ability to invert an equation, not its ability to predict real human facilities maintenance.

---

## 8. Leakage Audit

### A. Active Synthetic Model (`synthetic_training_data.csv`)
- **Direct Post-Hoc Leakage**: None (features were synthetically sampled prior to duration calculation).
- **Circularity Leakage**: Severe. The target was created by multiplying the features directly, creating 100% circularity.

### B. FMUCD Dataset (`training_data.csv`)
- **Severe Target Leakage Identified**:
  `training_data.csv` includes the following features:
  1. `labor_hours_log`: Log of total labor hours expended by technicians.
  2. `material_cost_log`: Log of total material cost spent on the work order.
  3. `cost_per_hour`: Ratio of total cost to labor hours.
- **Why this is catastrophic leakage**:
  In a production ticketing system, when a student submits a complaint about a broken AC, **zero labor hours have been worked** and **zero material costs have been billed**. Including final completed labor hours and final repair costs as input features to predict work order duration is textbook target leakage.

---

## 9. Data-Quality Audit

| Quality Dimension | `synthetic_training_data.csv` | `training_data.csv` (FMUCD) |
| :--- | :--- | :--- |
| **Missing Values** | 0 missing values | 122 missing values (`cost_per_hour`) |
| **Duplicate Records** | 0 duplicates | **215,965 duplicate rows (54.07%)** |
| **Negative Targets** | None (clipped at 0.5) | None (min = 1.0) |
| **Extreme Outliers** | Max capped at 60 days | Max is 321 days (~11 months) |
| **Category Consistency** | Matches frontend category enums | Uses MasterFormat system codes (`SystemDescription_*`) |
| **Formatting Anomalies**| None | Header contains trailing newline: `"SystemDescription_Selective Building Demolition \n"` |

---

## 10. Production-Contract Audit (The Invariant Prediction Bug)

We conducted live trace simulations reproducing the exact production caller sequence:

1. **Frontend Call** (`actions.ts` lines 240–253):
   ```json
   {
     "category": "Pipe Leakage",
     "severity": "CRITICAL",
     "damage_score": 50,
     "emergency_score": 50,
     "duplicate_count": 0,
     "room_health_score": 75,
     "building_type": "Academic",
     "time_of_year": "Monsoon",
     "is_weekend": 0,
     "technician_workload": 3,
     "department": "General",
     "material": "unknown"
   }
   ```
2. **Backend Processing** (`app.py` lines 53–58):
   ```python
   data = request.json
   df_input = pd.DataFrame([data])
   for col in expected_features:
       if col not in df_input.columns:
           df_input[col] = 0
   df_input = df_input[expected_features]
   ```
3. **Execution Trace**:
   - `df_input` contains columns `["category", "severity", ...]`.
   - `expected_features` contains `["category_Pipe Leakage", "severity_CRITICAL", ...]`.
   - Because `"category_Pipe Leakage"` is not a key in `data`, `app.py` creates column `"category_Pipe Leakage"` and sets it to **0**.
   - This occurs for all 35 dummy columns.
4. **Empirical Prediction Output Across Diverse Complaints**:
   - `Pipe Leakage` + `CRITICAL` $\rightarrow$ **6.6880 days** (6.7 days)
   - `Wall Damage` + `LOW` $\rightarrow$ **6.6880 days** (6.7 days)
   - `Wi-Fi Problem` + `MEDIUM` $\rightarrow$ **6.6880 days** (6.7 days)
   - `Electrical Fault` + `CRITICAL` $\rightarrow$ **6.6880 days** (6.7 days)

**Conclusion**: The production SLA model is functionally inert. It outputs a static constant value of 6.7 days (160.8 hours) for every complaint submitted through the system.

---

## 11. Research Suitability Assessment

### Classification: **CURRENT_DATA_NOT_SUITABLE**

### Supporting Scientific Evidence:
1. **Zero Real-World Ground Truth**: The deployed model was trained on data synthesized from a deterministic equation. Publishing an evaluation claiming high accuracy or correlation with real-world SLA performance would fail peer review.
2. **No Dynamic Variation in Production**: Due to the missing one-hot encoding stage in `app.py`, the deployed model does not provide dynamic predictions in the end-to-end pipeline.
3. **FMUCD Infeasibility**: The secondary dataset cannot simply be swapped in because:
   - Over half the dataset (54%) is duplicate rows.
   - It relies on post-resolution labor and cost features that do not exist at triage time.
   - Its 51-day average duration reflects heavy enterprise facilities renovation, not university student incident response.

---

## 12. Exact Limitations of Existing SLA Work

1. **No Real Observed SLA Ground Truth**: Neither dataset captures actual ticket creation-to-resolution turnaround times from an active campus facility management helpdesk.
2. **No Temporal Stationarity**: Synthetic data assumes stationary normal distributions for workload and season, ignoring real-world academic exam periods, semester transitions, or severe weather surges.
3. **No Trade-Specific Dispatch Realism**: Realistic maintenance SLA turnaround depends heavily on whether campus technicians are in-house or external third-party contractors (e.g., specialized elevator maintenance vs. general plumbing).

---

## 13. Whether Additional Data Are Required

# **YES. Additional real-world data are strictly required** if the project intends to make any empirical, peer-reviewed scientific claims regarding dynamic SLA prediction.

*(Note: If SynapseOS is evaluated strictly as an evidence-grounded triage, multimodal fusion, and duplicate detection system, the SLA predictor can remain a secondary demonstration feature, and research claims can focus on Phase 1–9. However, for an SLA research claim, new data is mandatory.)*

---

## 14. Exact Data Specification for Real-World SLA Modeling

Any proposed real-world dataset must satisfy the following strict criteria:

### A. What It Must NOT Be:
- It must **NOT** be a machine health, turbine vibration, bearing run-to-failure, or industrial equipment failure dataset (e.g., NASA turbofan, predictive maintenance sensor streams). Those datasets predict *Remaining Useful Life (RUL)* or *machine breakdown probability*, not human operational resolution duration.

### B. Required Target Variable:
- **`resolution_duration_hours`** or **`resolution_duration_days`**: The actual elapsed time between ticket submission (`created_at`) and technician resolution/closure (`resolved_at`).

### C. Required Pre-Resolution Feature Set (Zero Target Leakage):
All features must be knowable **at the exact moment the ticket is raised**:
1. `issue_category` / `trade`: Plumbing, Electrical, HVAC, Carpentry, IT, Custodial.
2. `initial_severity` / `priority`: Routine, Standard, High, Emergency.
3. `building_type` / `zone`: Academic, Lab, Residence, Administrative.
4. `submission_timestamp`: Hour of day, day of week, weekend indicator, academic term indicator.
5. `concurrent_active_backlog`: Number of open, unresolved tickets assigned to that department at the time of submission (measures queue depth without post-hoc leakage).
6. `reported_symptom_text` / `aspect_tokens`: Extracted incident descriptors.

### D. Semantic Compatibility Requirement:
- Must represent public, municipal, or campus work order management systems (e.g., Open City 311 service request datasets from NYC, Boston, or Chicago, which record real ticket creation and resolution timestamps for public building/infrastructure defects).

---

## 15. Recommended Next Steps

1. **Keep Model & Pipelines Frozen**: In accordance with Phase 9 integrity rules, do not alter production code, do not retrain models, and do not download datasets during this audit.
2. **Decouple SLA from Phase 9 Research Paper Scope**:
   - The primary research contributions of SynapseOS (Evidence Fusion, Multi-aspect SetFit classification, Vision-Language grounding, State Reconciliation, and Maintenance Priority Index) are empirical and verified.
   - Frame the SLA predictor in research manuscripts as an operational decision-support module rather than claiming dynamic ML regression superiority.
3. **Address the One-Hot Bug Post-Freeze**:
   - When a dedicated maintenance patch phase is authorized, update `app.py` to correctly map categorical inputs to one-hot dummy columns using a pre-saved `OneHotEncoder` or dictionary mapper, or replace the synthetic XGBoost model with a calibrated operational lookup table based on `synapseos-app/src/lib/sla-config.ts`.
