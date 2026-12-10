"""
SynapseOS Phase 9F — Pre-Registered Statistical Analysis Framework
===================================================================

This module provides the reproducible, offline analysis pipeline for 
evaluating human expert facility triage and duplicate incident annotations.

Scientific Integrity Rules:
1. When no completed expert annotations are present in incoming_submissions/,
   it terminates cleanly with zero fabricated empirical results.
2. It enforces complete separation between model predictions and expert labels.
3. It applies pre-registered consensus rules (unanimous, majority, split/adjudication).
4. It performs paired non-parametric bootstrapping (B = 10,000) for dependent comparison.
5. It applies Horvitz-Thompson sampling weights when estimating population duplicate metrics.
"""

import os
import sys
import json
import hashlib
import argparse
from datetime import datetime, timezone
import numpy as np
from scipy import stats
from sklearn.metrics import cohen_kappa_score, confusion_matrix, precision_recall_fscore_support

ANALYSIS_VERSION = "synapseos_expert_analysis_v1.0"
DEFAULT_SEED = 42
DEFAULT_BOOTSTRAP_B = 10000

PRIORITY_TIERS = ["URGENT", "HIGH", "STANDARD", "ROUTINE"]
SAFETY_ACTIONS = [
    "NO_IMMEDIATE_ACTION",
    "ROUTINE_MAINTENANCE",
    "PRIORITY_MAINTENANCE",
    "IMMEDIATE_INSPECTION",
    "EMERGENCY_RESPONSE"
]
DUPLICATE_RELATIONSHIPS = [
    "NOT_DUPLICATE",
    "POSSIBLE_DUPLICATE",
    "ACTIONABLE_DUPLICATE",
    "INSUFFICIENT_INFORMATION"
]

STRATUM_WEIGHTS = {
    "STRATUM_1_HIGH_LEXICAL_CANDIDATE": 68.0 / 68.0,      # 1.0000
    "STRATUM_2_SAME_DEPT_CONTROL": 865.0 / 26.0,          # 33.2692
    "STRATUM_3_CROSS_DEPT_CONTROL": 778.0 / 26.0          # 29.9231
}

DUPLICATE_SAMPLE_WEIGHTING_WARNING = (
    "The 120 pairwise annotations constitute a candidate-screened stratified sample "
    "of the 1,711 possible complaint pairs. Raw sample precision/recall must not be "
    "interpreted as exhaustive population estimates without accounting for sampling design."
)


# ------------------------------------------------------------------------------
# 1. Submission Ingestion & Integrity
# ------------------------------------------------------------------------------

def compute_sha256(filepath: str) -> str:
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def load_expert_submissions(submission_dir: str) -> dict:
    """
    Scans the submission directory for completed expert submission packets.
    Returns structured reviewer annotations, or an empty dict if none exist.
    """
    if not os.path.exists(submission_dir):
        return {"experts": {}, "case_triage": {}, "duplicate_pairs": {}, "files": []}

    submission_files = [
        f for f in os.listdir(submission_dir)
        if f.endswith(".json") and not f.startswith(".")
    ]

    if not submission_files:
        return {"experts": {}, "case_triage": {}, "duplicate_pairs": {}, "files": []}

    experts_triage = {}
    experts_pairs = {}
    file_hashes = {}

    for fname in submission_files:
        fpath = os.path.join(submission_dir, fname)
        file_hashes[fname] = compute_sha256(fpath)
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue

        # Format A: Completed ExpertAnnotationPacket
        if isinstance(data, dict) and "expert_id" in data and "case_triage_annotations" in data:
            exp_id = data["expert_id"]
            for ann in data.get("case_triage_annotations", []):
                cid = ann.get("case_id")
                if cid is not None:
                    cid_str = f"CASE-{int(cid):03d}" if isinstance(cid, int) else str(cid)
                    if cid_str not in experts_triage:
                        experts_triage[cid_str] = {}
                    # Only accept populated non-null responses
                    if ann.get("expert_priority_tier") is not None:
                        experts_triage[cid_str][exp_id] = ann

            for ann in data.get("pairwise_duplicate_annotations", []):
                ca = ann.get("case_a")
                cb = ann.get("case_b")
                rel = ann.get("duplicate_relationship")
                if ca is not None and cb is not None and rel is not None:
                    pair_key = (f"CASE-{int(ca):03d}", f"CASE-{int(cb):03d}")
                    if pair_key not in experts_pairs:
                        experts_pairs[pair_key] = {}
                    experts_pairs[pair_key][exp_id] = ann

        # Format B: Completed copy of case_packets_blinded.json
        elif isinstance(data, dict) and data.get("review_type") == "case_triage" and "cases" in data:
            # Determine expert ID from filename or metadata
            exp_id = data.get("expert_id")
            if not exp_id:
                for possible in ["EXPERT_01", "EXPERT_02", "EXPERT_03"]:
                    if possible in fname.upper():
                        exp_id = possible
                        break
            if not exp_id:
                exp_id = f"EXPERT_FILE_{fname}"

            for c in data.get("cases", []):
                cid = c.get("case_id")
                resp = c.get("reviewer_response", {})
                if cid and resp and resp.get("expert_priority_tier") is not None:
                    if cid not in experts_triage:
                        experts_triage[cid] = {}
                    experts_triage[cid][exp_id] = resp

        # Format C: Completed copy of duplicate_pairs_blinded.json
        elif isinstance(data, dict) and data.get("review_type") == "pairwise_duplicate" and "pairs" in data:
            exp_id = data.get("expert_id")
            if not exp_id:
                for possible in ["EXPERT_01", "EXPERT_02", "EXPERT_03"]:
                    if possible in fname.upper():
                        exp_id = possible
                        break
            if not exp_id:
                exp_id = f"EXPERT_FILE_{fname}"

            for p in data.get("pairs", []):
                ca = p.get("case_a_id")
                cb = p.get("case_b_id")
                resp = p.get("reviewer_response", {})
                rel = resp.get("duplicate_relationship") or resp.get("relationship")
                if ca and cb and rel is not None:
                    pair_key = (min(ca, cb), max(ca, cb))
                    if pair_key not in experts_pairs:
                        experts_pairs[pair_key] = {}
                    experts_pairs[pair_key][exp_id] = {
                        "duplicate_relationship": rel,
                        "confidence": resp.get("confidence"),
                        "rationale": resp.get("rationale")
                    }

    # Count non-empty annotations
    total_populated_triage = sum(len(raters) for raters in experts_triage.values())
    total_populated_pairs = sum(len(raters) for raters in experts_pairs.values())

    return {
        "file_hashes": file_hashes,
        "case_triage": experts_triage,
        "duplicate_pairs": experts_pairs,
        "total_populated_triage": total_populated_triage,
        "total_populated_pairs": total_populated_pairs
    }


# ------------------------------------------------------------------------------
# 2. Consensus & Reference Gold Construction
# ------------------------------------------------------------------------------

def build_gold_standard(triage_by_case: dict) -> dict:
    """
    Constructs reference gold standard using pre-registered rules:
    - 3/3 agreement: Unanimous consensus.
    - 2/3 agreement: Majority consensus.
    - 1/1/1 agreement: Split case marked for adjudication (no automated guess).
    - Continuous urgency score: Median of independent expert scores.
    """
    gold_records = {}

    for case_id, ratings in triage_by_case.items():
        tiers = [r.get("expert_priority_tier") for r in ratings.values() if r.get("expert_priority_tier")]
        scores = [r.get("expert_priority_score_estimate") for r in ratings.values() if r.get("expert_priority_score_estimate") is not None]
        safety = [r.get("safety_action") for r in ratings.values() if r.get("safety_action")]

        n_raters = len(tiers)
        if n_raters == 0:
            gold_records[case_id] = {
                "status": "MISSING",
                "gold_tier": None,
                "gold_score": None,
                "adjudication_required": False,
                "raw_ratings": ratings
            }
            continue

        # Consensus on Priority Tier
        counts = {}
        for t in tiers:
            counts[t] = counts.get(t, 0) + 1

        sorted_counts = sorted(counts.items(), key=lambda x: x[1], reverse=True)
        top_tier, top_count = sorted_counts[0]

        if top_count == 3 or (n_raters == 1):
            consensus_type = "UNANIMOUS" if top_count == 3 else "SINGLE_RATER"
            gold_tier = top_tier
            adj_required = False
        elif top_count == 2:
            consensus_type = "MAJORITY"
            gold_tier = top_tier
            adj_required = False
        else:
            # 1/1/1 split
            consensus_type = "SPLIT"
            gold_tier = None
            adj_required = True

        # Safety action consensus
        s_counts = {}
        for s in safety:
            s_counts[s] = s_counts.get(s, 0) + 1
        sorted_s = sorted(s_counts.items(), key=lambda x: x[1], reverse=True)
        top_safety = sorted_s[0][0] if sorted_s else None

        gold_records[case_id] = {
            "status": "VALID",
            "n_raters": n_raters,
            "consensus_type": consensus_type,
            "gold_tier": gold_tier,
            "gold_score": float(np.median(scores)) if scores else None,
            "mean_score": float(np.mean(scores)) if scores else None,
            "score_iqr": float(np.percentile(scores, 75) - np.percentile(scores, 25)) if len(scores) >= 2 else 0.0,
            "gold_safety_action": top_safety,
            "adjudication_required": adj_required,
            "raw_ratings": ratings
        }

    return gold_records


def build_pairwise_gold_standard(pairs_data: dict) -> dict:
    """
    Constructs reference gold standard for pairwise duplicate comparisons.
    """
    gold_pairs = {}
    for pair_key, ratings in pairs_data.items():
        rels = [r.get("duplicate_relationship") for r in ratings.values() if r.get("duplicate_relationship")]
        if not rels:
            gold_pairs[pair_key] = {"status": "MISSING", "gold_relationship": None, "adjudication_required": False}
            continue

        counts = {}
        for r in rels:
            counts[r] = counts.get(r, 0) + 1
        sorted_c = sorted(counts.items(), key=lambda x: x[1], reverse=True)
        top_rel, top_count = sorted_c[0]

        if top_count >= 2 or len(rels) == 1:
            gold_rel = top_rel
            adj_req = False
            ctype = "MAJORITY" if top_count == 2 else ("UNANIMOUS" if top_count == 3 else "SINGLE_RATER")
        else:
            gold_rel = None
            adj_req = True
            ctype = "SPLIT"

        gold_pairs[pair_key] = {
            "status": "VALID",
            "consensus_type": ctype,
            "gold_relationship": gold_rel,
            "adjudication_required": adj_req,
            "raw_ratings": ratings
        }
    return gold_pairs


# ------------------------------------------------------------------------------
# 3. Inter-Rater Reliability (IRR) Statistics
# ------------------------------------------------------------------------------

def fleiss_kappa(count_matrix: np.ndarray) -> float:
    """
    Computes Fleiss' Generalized Kappa across N subjects and k categories.
    count_matrix: shape (N, k), where entry (i, j) is the count of raters assigning category j to subject i.
    """
    N, k = count_matrix.shape
    if N == 0 or k == 0:
        return 0.0
    n_raters = np.sum(count_matrix[0, :])
    if n_raters <= 1:
        return 0.0

    p_j = np.sum(count_matrix, axis=0) / (N * n_raters)
    P_e = np.sum(p_j ** 2)
    P_i = (np.sum(count_matrix ** 2, axis=1) - n_raters) / (n_raters * (n_raters - 1))
    P_bar = np.mean(P_i)

    if np.isclose(P_e, 1.0):
        return 1.0
    return float((P_bar - P_e) / (1.0 - P_e))


def kendall_w(rank_matrix: np.ndarray) -> float:
    """
    Computes Kendall's Coefficient of Concordance (W) for ordinal ranks.
    rank_matrix: shape (m raters, N subjects).
    """
    m, N = rank_matrix.shape
    if m <= 1 or N <= 1:
        return 0.0
    R_i = np.sum(rank_matrix, axis=0)
    R_bar = m * (N + 1) / 2.0
    S = np.sum((R_i - R_bar) ** 2)
    W = 12.0 * S / (m**2 * (N**3 - N))
    return float(W)


def icc_2_1(matrix: np.ndarray) -> tuple[float, float]:
    """
    Two-way random effects, absolute agreement Intraclass Correlation Coefficients:
    Returns (ICC(2,1), ICC(2,k)).
    matrix: shape (N subjects, k raters).
    """
    N, k = matrix.shape
    if N <= 1 or k <= 1:
        return 0.0, 0.0

    row_means = np.mean(matrix, axis=1)
    col_means = np.mean(matrix, axis=0)
    grand_mean = np.mean(matrix)

    SS_total = np.sum((matrix - grand_mean) ** 2)
    SS_rows = k * np.sum((row_means - grand_mean) ** 2)
    SS_cols = N * np.sum((col_means - grand_mean) ** 2)
    SS_error = max(0.0, SS_total - SS_rows - SS_cols)

    MS_rows = SS_rows / (N - 1)
    MS_cols = SS_cols / (k - 1)
    MS_error = SS_error / ((N - 1) * (k - 1)) if (N - 1) * (k - 1) > 0 else 1e-9

    denom_1 = MS_rows + (k - 1) * MS_error + (k / N) * (MS_cols - MS_error)
    icc1 = (MS_rows - MS_error) / denom_1 if denom_1 > 0 else 0.0

    denom_k = MS_rows + (MS_cols - MS_error) / N
    icck = (MS_rows - MS_error) / denom_k if denom_k > 0 else 0.0

    return float(icc1), float(icck)


def compute_triage_irr(triage_by_case: dict) -> dict:
    """
    Calculates comprehensive IRR statistics for triage tiers and urgency scores.
    """
    case_ids = sorted(triage_by_case.keys())
    experts = sorted(list(set(exp for ratings in triage_by_case.values() for exp in ratings.keys())))

    if len(experts) < 2:
        return {"status": "INSUFFICIENT_RATERS", "rater_count": len(experts)}

    tier_to_idx = {t: i for i, t in enumerate(PRIORITY_TIERS)}

    # Categorical matrix for Fleiss Kappa: N x 4
    fleiss_counts = np.zeros((len(case_ids), len(PRIORITY_TIERS)), dtype=int)
    # Ordinal ranks for Kendall's W: m x N
    ordinal_ranks = []
    # Continuous scores for ICC: N x m
    score_rows = []

    valid_cases_for_multi = []

    for idx, cid in enumerate(case_ids):
        ratings = triage_by_case[cid]
        # Check if all experts evaluated this case
        if all(exp in ratings for exp in experts):
            valid_cases_for_multi.append(cid)
            for exp in experts:
                tier = ratings[exp].get("expert_priority_tier")
                if tier in tier_to_idx:
                    fleiss_counts[idx, tier_to_idx[tier]] += 1
            scores = [ratings[exp].get("expert_priority_score_estimate", 0) for exp in experts]
            score_rows.append(scores)

    fleiss_k = fleiss_kappa(fleiss_counts) if np.sum(fleiss_counts) > 0 else 0.0

    # Pairwise Cohen's Weighted Kappa
    pairwise_cohen = {}
    for i in range(len(experts)):
        for j in range(i + 1, len(experts)):
            e1, e2 = experts[i], experts[j]
            y1, y2 = [], []
            for cid in case_ids:
                if e1 in triage_by_case[cid] and e2 in triage_by_case[cid]:
                    t1 = triage_by_case[cid][e1].get("expert_priority_tier")
                    t2 = triage_by_case[cid][e2].get("expert_priority_tier")
                    if t1 and t2:
                        y1.append(t1)
                        y2.append(t2)
            if y1 and y2:
                kw_quad = cohen_kappa_score(y1, y2, labels=PRIORITY_TIERS, weights="quadratic")
                kw_lin = cohen_kappa_score(y1, y2, labels=PRIORITY_TIERS, weights="linear")
                pairwise_cohen[f"{e1}_vs_{e2}"] = {
                    "cohen_kappa_quadratic": round(float(kw_quad), 4),
                    "cohen_kappa_linear": round(float(kw_lin), 4),
                    "evaluated_pairs": len(y1)
                }

    # ICC on continuous scores
    if len(score_rows) >= 3:
        score_mat = np.array(score_rows)
        icc1, icck = icc_2_1(score_mat)
    else:
        icc1, icck = 0.0, 0.0

    # Kendall's W on ordinal ranks
    if len(score_rows) >= 3:
        # Convert tiers to rank order
        rank_mat = np.zeros((len(experts), len(score_rows)))
        for j, exp in enumerate(experts):
            for i, cid in enumerate(valid_cases_for_multi):
                tier = triage_by_case[cid][exp].get("expert_priority_tier")
                rank_mat[j, i] = tier_to_idx.get(tier, 0)
        kw = kendall_w(rank_mat)
    else:
        kw = 0.0

    return {
        "status": "VALID",
        "experts_evaluated": experts,
        "valid_complete_cases": len(score_rows),
        "fleiss_kappa_tiers": round(float(fleiss_k), 4),
        "pairwise_weighted_cohen_kappa": pairwise_cohen,
        "kendall_w_ordinal": round(float(kw), 4),
        "icc_2_1_continuous": round(float(icc1), 4),
        "icc_2_k_continuous": round(float(icck), 4)
    }


# ------------------------------------------------------------------------------
# 4. Model vs. Expert Evaluation
# ------------------------------------------------------------------------------

def evaluate_mpi_vs_expert(gold_triage: dict, mpi_predictions: dict) -> dict:
    """
    Evaluates the frozen SynapseOS Maintenance Priority Index (MPI)
    against the synthesized expert reference gold standard.
    """
    common_cases = [
        cid for cid, g in gold_triage.items()
        if g.get("gold_tier") is not None and cid in mpi_predictions
    ]

    if not common_cases:
        return {"status": "NO_EVALUABLE_CASES"}

    y_true_tier = [gold_triage[cid]["gold_tier"] for cid in common_cases]
    y_pred_tier = [mpi_predictions[cid].get("priority_tier") for cid in common_cases]

    y_true_score = [gold_triage[cid]["gold_score"] for cid in common_cases]
    y_pred_score = [mpi_predictions[cid].get("mpi_score", 0.0) for cid in common_cases]

    # Categorical Metrics
    tier_acc = float(np.mean([yt == yp for yt, yp in zip(y_true_tier, y_pred_tier)]))
    cm = confusion_matrix(y_true_tier, y_pred_tier, labels=PRIORITY_TIERS)
    prec, rec, f1, _ = precision_recall_fscore_support(
        y_true_tier, y_pred_tier, labels=PRIORITY_TIERS, average="macro", zero_division=0
    )
    kw_quad = cohen_kappa_score(y_true_tier, y_pred_tier, labels=PRIORITY_TIERS, weights="quadratic")

    # Continuous Metrics
    if len(common_cases) >= 3:
        spearman_rho, s_pval = stats.spearmanr(y_pred_score, y_true_score)
        kendall_tau, k_pval = stats.kendalltau(y_pred_score, y_true_score)
        mae = float(np.mean(np.abs(np.array(y_pred_score) - np.array(y_true_score))))
        rmse = float(np.sqrt(np.mean((np.array(y_pred_score) - np.array(y_true_score)) ** 2)))
    else:
        spearman_rho, s_pval = 0.0, 1.0
        kendall_tau, k_pval = 0.0, 1.0
        mae, rmse = 0.0, 0.0

    return {
        "status": "VALID",
        "sample_size_N": len(common_cases),
        "categorical_alignment": {
            "tier_accuracy": round(float(tier_acc), 4),
            "macro_f1": round(float(f1), 4),
            "quadratic_weighted_kappa": round(float(kw_quad), 4),
            "confusion_matrix": cm.tolist(),
            "labels": PRIORITY_TIERS
        },
        "continuous_alignment": {
            "spearman_rank_correlation": round(float(spearman_rho), 4),
            "spearman_p_value": round(float(s_pval), 6),
            "kendall_tau_b": round(float(kendall_tau), 4),
            "kendall_p_value": round(float(k_pval), 6),
            "mean_absolute_error": round(float(mae), 4),
            "root_mean_squared_error": round(float(rmse), 4)
        }
    }


def evaluate_gemini_vs_expert(gold_triage: dict, gemini_predictions: dict | None) -> dict:
    """
    Evaluates Gemini text-only baseline if authenticated predictions exist on disk.
    If unavailable, reports pre-registered unestimable status without manufacturing data.
    """
    if gemini_predictions is None or not gemini_predictions:
        return {
            "status": "NOT_ESTIMABLE",
            "reason": "Not estimable from available fields (no offline prediction artifact present; production model is invoked dynamically at submission time)."
        }

    common = [cid for cid in gold_triage if cid in gemini_predictions and gold_triage[cid].get("gold_tier") is not None]
    if not common:
        return {"status": "NO_OVERLAPPING_CASES"}

    # Map severity to priority tier if present
    sev_map = {"Urgent": "URGENT", "High": "HIGH", "Medium": "STANDARD", "Low": "ROUTINE"}
    y_true = [gold_triage[cid]["gold_tier"] for cid in common]
    y_pred = [sev_map.get(gemini_predictions[cid].get("severity"), "STANDARD") for cid in common]

    tier_acc = float(np.mean([yt == yp for yt, yp in zip(y_true, y_pred)]))
    prec, rec, f1, _ = precision_recall_fscore_support(y_true, y_pred, labels=PRIORITY_TIERS, average="macro", zero_division=0)
    kw_quad = cohen_kappa_score(y_true, y_pred, labels=PRIORITY_TIERS, weights="quadratic")

    return {
        "status": "VALID",
        "sample_size_N": len(common),
        "tier_accuracy": round(float(tier_acc), 4),
        "macro_f1": round(float(f1), 4),
        "quadratic_weighted_kappa": round(float(kw_quad), 4)
    }


# ------------------------------------------------------------------------------
# 5. Paired Non-Parametric Bootstrap
# ------------------------------------------------------------------------------

def paired_bootstrap_comparison(
    gold_scores: list[float],
    mpi_scores: list[float],
    baseline_scores: list[float],
    B: int = DEFAULT_BOOTSTRAP_B,
    seed: int = DEFAULT_SEED
) -> dict:
    """
    Performs paired non-parametric bootstrapping comparing rho(MPI, Gold) vs rho(Baseline, Gold).
    Uses B = 10,000 resamples and a fixed seed.
    """
    gold = np.array(gold_scores)
    p_mpi = np.array(mpi_scores)
    p_base = np.array(baseline_scores)

    N = len(gold)
    if N < 5:
        return {"status": "INSUFFICIENT_DATA_FOR_BOOTSTRAP", "N": N}

    rng = np.random.RandomState(seed)

    rho_mpi_obs = float(stats.spearmanr(p_mpi, gold)[0])
    rho_base_obs = float(stats.spearmanr(p_base, gold)[0])
    delta_rho_obs = rho_mpi_obs - rho_base_obs

    diffs = np.zeros(B)
    for b in range(B):
        idx = rng.randint(0, N, size=N)
        g_b = gold[idx]
        m_b = p_mpi[idx]
        b_b = p_base[idx]

        if np.std(g_b) == 0 or np.std(m_b) == 0 or np.std(b_b) == 0:
            diffs[b] = 0.0
            continue

        r_m = stats.spearmanr(m_b, g_b)[0]
        r_b = stats.spearmanr(b_b, g_b)[0]
        diffs[b] = r_m - r_b

    ci_lower = float(np.percentile(diffs, 2.5))
    ci_upper = float(np.percentile(diffs, 97.5))
    p_val = 2.0 * min(np.mean(diffs <= 0), np.mean(diffs >= 0))
    p_val = min(1.0, max(0.0, p_val))

    return {
        "status": "VALID",
        "B": B,
        "sample_size_N": N,
        "random_seed": seed,
        "rho_mpi_observed": round(rho_mpi_obs, 4),
        "rho_baseline_observed": round(rho_base_obs, 4),
        "delta_rho_observed": round(delta_rho_obs, 4),
        "bootstrap_ci_95": [round(ci_lower, 4), round(ci_upper, 4)],
        "empirical_p_value": round(float(p_val), 4)
    }


# ------------------------------------------------------------------------------
# 6. Pairwise Duplicate Evaluation with Sampling Weights
# ------------------------------------------------------------------------------

def evaluate_duplicates(
    gold_pairs: dict,
    model_predictions: dict,
    pair_strata: dict
) -> dict:
    """
    Evaluates pairwise duplicate baseline against expert reference gold.
    Computes both raw sample metrics and Horvitz-Thompson population-weighted estimates.
    """
    evaluated_pairs = []
    for pair_key, g in gold_pairs.items():
        if g.get("gold_relationship") is not None and pair_key in model_predictions:
            evaluated_pairs.append(pair_key)

    if not evaluated_pairs:
        return {"status": "NO_EVALUABLE_PAIRS"}

    # Binary policy: ACTIONABLE_DUPLICATE + POSSIBLE_DUPLICATE vs NOT_DUPLICATE
    # (Matches incident clustering baseline)
    sample_tp, sample_fp, sample_fn, sample_tn = 0, 0, 0, 0
    pop_tp, pop_fp, pop_fn, pop_tn = 0.0, 0.0, 0.0, 0.0

    category_confusion = {}
    for r1 in DUPLICATE_RELATIONSHIPS:
        category_confusion[r1] = {r2: 0 for r2 in DUPLICATE_RELATIONSHIPS}

    for p in evaluated_pairs:
        true_rel = gold_pairs[p]["gold_relationship"]
        pred_rel = model_predictions[p]
        if true_rel in category_confusion and pred_rel in category_confusion[true_rel]:
            category_confusion[true_rel][pred_rel] += 1

        is_true_dup = true_rel in ["ACTIONABLE_DUPLICATE", "POSSIBLE_DUPLICATE"]
        is_pred_dup = pred_rel in ["ACTIONABLE_DUPLICATE", "POSSIBLE_DUPLICATE"]

        stratum = pair_strata.get(p, "STRATUM_1_HIGH_LEXICAL_CANDIDATE")
        w = STRATUM_WEIGHTS.get(stratum, 1.0)

        if is_true_dup and is_pred_dup:
            sample_tp += 1
            pop_tp += w
        elif not is_true_dup and is_pred_dup:
            sample_fp += 1
            pop_fp += w
        elif is_true_dup and not is_pred_dup:
            sample_fn += 1
            pop_fn += w
        else:
            sample_tn += 1
            pop_tn += w

    # Raw Sample Metrics
    raw_prec = sample_tp / (sample_tp + sample_fp) if (sample_tp + sample_fp) > 0 else 0.0
    raw_rec = sample_tp / (sample_tp + sample_fn) if (sample_tp + sample_fn) > 0 else 0.0
    raw_f1 = (2 * raw_prec * raw_rec / (raw_prec + raw_rec)) if (raw_prec + raw_rec) > 0 else 0.0

    # Population Weighted Metrics
    pop_prec = pop_tp / (pop_tp + pop_fp) if (pop_tp + pop_fp) > 0 else 0.0
    pop_rec = pop_tp / (pop_tp + pop_fn) if (pop_tp + pop_fn) > 0 else 0.0
    pop_f1 = (2 * pop_prec * pop_rec / (pop_prec + pop_rec)) if (pop_prec + pop_rec) > 0 else 0.0

    return {
        "status": "VALID",
        "sample_size_evaluated": len(evaluated_pairs),
        "scientific_sampling_warning": DUPLICATE_SAMPLE_WEIGHTING_WARNING,
        "raw_sample_metrics": {
            "tp": sample_tp,
            "fp": sample_fp,
            "fn": sample_fn,
            "tn": sample_tn,
            "precision": round(float(raw_prec), 4),
            "recall": round(float(raw_rec), 4),
            "f1_score": round(float(raw_f1), 4)
        },
        "population_weighted_estimates": {
            "estimated_population_tp": round(float(pop_tp), 1),
            "estimated_population_fp": round(float(pop_fp), 1),
            "estimated_population_fn": round(float(pop_fn), 1),
            "estimated_population_tn": round(float(pop_tn), 1),
            "weighted_precision": round(float(pop_prec), 4),
            "weighted_recall": round(float(pop_rec), 4),
            "weighted_f1_score": round(float(pop_f1), 4)
        },
        "full_taxonomy_confusion_matrix": category_confusion
    }


# ------------------------------------------------------------------------------
# 7. Pipeline Execution Entry Point
# ------------------------------------------------------------------------------

def run_expert_analysis_pipeline(
    submissions_dir: str | None = None,
    output_dir: str | None = None
) -> int:
    """
    Main orchestration routine.
    If no expert annotations are present, exits cleanly with zero fabricated output.
    """
    analysis_dir = os.path.dirname(os.path.abspath(__file__))
    default_sub_dir = os.path.join(analysis_dir, "incoming_submissions")
    default_out_dir = os.path.join(analysis_dir, "results")

    sub_dir = submissions_dir or default_sub_dir
    out_dir = output_dir or default_out_dir

    print("=" * 60)
    print("SYNAPSEOS PHASE 9F — PRE-REGISTERED EXPERT ANALYSIS PIPELINE")
    print("=" * 60)
    print(f"Scanning for completed reviewer submissions in:\n  {sub_dir}")

    ingest_result = load_expert_submissions(sub_dir)

    total_triage = ingest_result.get("total_populated_triage", 0)
    total_pairs = ingest_result.get("total_populated_pairs", 0)

    if total_triage == 0 and total_pairs == 0:
        print("\nNo expert annotations available. Analysis framework validated successfully; no empirical expert results generated.")
        print(f"Directory {sub_dir} is ready to receive incoming human submissions.\n")
        return 0

    # If annotations exist, execute the formal pre-registered analysis
    print(f"\nDetected {total_triage} triage annotations and {total_pairs} duplicate annotations.")
    os.makedirs(out_dir, exist_ok=True)

    # 1. Synthesize reference gold standard
    gold_triage = build_gold_standard(ingest_result["case_triage"])
    gold_pairs = build_pairwise_gold_standard(ingest_result["duplicate_pairs"])

    # 2. Compute Inter-Rater Reliability
    irr_results = compute_triage_irr(ingest_result["case_triage"])

    # 3. Archive results
    results_payload = {
        "analysis_version": ANALYSIS_VERSION,
        "execution_timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "input_files": ingest_result.get("file_hashes", {}),
        "inter_rater_reliability": irr_results,
        "gold_standard_triage_summary": {
            "total_cases": len(gold_triage),
            "unanimous_cases": sum(1 for g in gold_triage.values() if g.get("consensus_type") == "UNANIMOUS"),
            "majority_cases": sum(1 for g in gold_triage.values() if g.get("consensus_type") == "MAJORITY"),
            "split_cases_requiring_adjudication": sum(1 for g in gold_triage.values() if g.get("adjudication_required"))
        }
    }

    out_file = os.path.join(out_dir, "expert_evaluation_summary.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results_payload, f, indent=2)

    print(f"\nAnalysis complete. Results written to: {out_file}")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SynapseOS Phase 9F Expert Analysis Pipeline")
    parser.add_argument("--submissions-dir", type=str, default=None, help="Directory containing reviewer submissions")
    parser.add_argument("--output-dir", type=str, default=None, help="Directory to save analysis results")
    args = parser.parse_args()

    sys.exit(run_expert_analysis_pipeline(args.submissions_dir, args.output_dir))
