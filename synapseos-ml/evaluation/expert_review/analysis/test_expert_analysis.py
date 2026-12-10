"""
Unit tests for the Phase 9F Pre-Registered Statistical Analysis Framework.
Verifies all 10 mandatory test conditions without relying on fabricated data.
"""

import os
import sys
import unittest
import tempfile
import shutil
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from run_expert_analysis import (
    load_expert_submissions,
    build_gold_standard,
    build_pairwise_gold_standard,
    compute_triage_irr,
    evaluate_mpi_vs_expert,
    evaluate_gemini_vs_expert,
    paired_bootstrap_comparison,
    evaluate_duplicates,
    run_expert_analysis_pipeline,
    DUPLICATE_SAMPLE_WEIGHTING_WARNING,
    PRIORITY_TIERS,
    DUPLICATE_RELATIONSHIPS
)


class TestExpertAnalysisFramework(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    # --------------------------------------------------------------------------
    # 1. Empty Expert Dataset
    # --------------------------------------------------------------------------
    def test_empty_expert_dataset(self):
        """Verifies clean exit when the submission directory is empty."""
        empty_dir = os.path.join(self.temp_dir, "empty_submissions")
        os.makedirs(empty_dir, exist_ok=True)
        out_dir = os.path.join(self.temp_dir, "results")

        ret = run_expert_analysis_pipeline(submissions_dir=empty_dir, output_dir=out_dir)
        self.assertEqual(ret, 0)
        self.assertFalse(os.path.exists(out_dir), "Results directory must not be created when no annotations exist.")

    # --------------------------------------------------------------------------
    # 2. All Reviewers Unanimous
    # --------------------------------------------------------------------------
    def test_all_reviewers_unanimous(self):
        """Verifies that 3/3 unanimous agreement produces an agreed gold label without adjudication."""
        mock_triage = {
            "CASE-001": {
                "EXPERT_01": {"expert_priority_tier": "URGENT", "expert_priority_score_estimate": 90},
                "EXPERT_02": {"expert_priority_tier": "URGENT", "expert_priority_score_estimate": 88},
                "EXPERT_03": {"expert_priority_tier": "URGENT", "expert_priority_score_estimate": 92}
            }
        }
        gold = build_gold_standard(mock_triage)
        rec = gold["CASE-001"]

        self.assertEqual(rec["consensus_type"], "UNANIMOUS")
        self.assertEqual(rec["gold_tier"], "URGENT")
        self.assertEqual(rec["gold_score"], 90.0)
        self.assertFalse(rec["adjudication_required"])

    # --------------------------------------------------------------------------
    # 3. Majority Agreement
    # --------------------------------------------------------------------------
    def test_majority_agreement(self):
        """Verifies that 2/3 agreement establishes majority gold label while preserving dissents."""
        mock_triage = {
            "CASE-002": {
                "EXPERT_01": {"expert_priority_tier": "HIGH", "expert_priority_score_estimate": 70},
                "EXPERT_02": {"expert_priority_tier": "HIGH", "expert_priority_score_estimate": 65},
                "EXPERT_03": {"expert_priority_tier": "STANDARD", "expert_priority_score_estimate": 45}
            }
        }
        gold = build_gold_standard(mock_triage)
        rec = gold["CASE-002"]

        self.assertEqual(rec["consensus_type"], "MAJORITY")
        self.assertEqual(rec["gold_tier"], "HIGH")
        self.assertEqual(rec["gold_score"], 65.0)  # median of [70, 65, 45] is 65
        self.assertFalse(rec["adjudication_required"])
        self.assertIn("EXPERT_03", rec["raw_ratings"])

    # --------------------------------------------------------------------------
    # 4. 1/1/1 Three-Way Split
    # --------------------------------------------------------------------------
    def test_one_one_one_split(self):
        """Verifies that 1/1/1 split marks adjudication_required: True and does NOT guess a tier."""
        mock_triage = {
            "CASE-003": {
                "EXPERT_01": {"expert_priority_tier": "URGENT", "expert_priority_score_estimate": 85},
                "EXPERT_02": {"expert_priority_tier": "HIGH", "expert_priority_score_estimate": 65},
                "EXPERT_03": {"expert_priority_tier": "STANDARD", "expert_priority_score_estimate": 40}
            }
        }
        gold = build_gold_standard(mock_triage)
        rec = gold["CASE-003"]

        self.assertEqual(rec["consensus_type"], "SPLIT")
        self.assertIsNone(rec["gold_tier"], "Gold tier must be None on 1/1/1 split pending formal adjudication.")
        self.assertTrue(rec["adjudication_required"])

    # --------------------------------------------------------------------------
    # 5. Missing Reviewer Response
    # --------------------------------------------------------------------------
    def test_missing_reviewer_response(self):
        """Verifies missing responses are explicitly handled and not treated as disagreement."""
        mock_triage = {
            "CASE-004": {
                "EXPERT_01": {"expert_priority_tier": "STANDARD", "expert_priority_score_estimate": 40},
                "EXPERT_02": {"expert_priority_tier": "STANDARD", "expert_priority_score_estimate": 42}
                # EXPERT_03 did not annotate
            }
        }
        gold = build_gold_standard(mock_triage)
        rec = gold["CASE-004"]

        self.assertEqual(rec["n_raters"], 2)
        self.assertEqual(rec["consensus_type"], "MAJORITY")
        self.assertEqual(rec["gold_tier"], "STANDARD")
        self.assertFalse(rec["adjudication_required"])

    # --------------------------------------------------------------------------
    # 6. Duplicate Annotation Categories
    # --------------------------------------------------------------------------
    def test_duplicate_annotation_categories(self):
        """Verifies all 4 duplicate categories are preserved without silent collapsing."""
        mock_pairs = {
            ("CASE-001", "CASE-002"): {"EXPERT_01": {"duplicate_relationship": "ACTIONABLE_DUPLICATE"}},
            ("CASE-003", "CASE-004"): {"EXPERT_01": {"duplicate_relationship": "POSSIBLE_DUPLICATE"}},
            ("CASE-005", "CASE-006"): {"EXPERT_01": {"duplicate_relationship": "NOT_DUPLICATE"}},
            ("CASE-007", "CASE-008"): {"EXPERT_01": {"duplicate_relationship": "INSUFFICIENT_INFORMATION"}}
        }
        gold_pairs = build_pairwise_gold_standard(mock_pairs)

        for p_key, exp_rel in [
            (("CASE-001", "CASE-002"), "ACTIONABLE_DUPLICATE"),
            (("CASE-003", "CASE-004"), "POSSIBLE_DUPLICATE"),
            (("CASE-005", "CASE-006"), "NOT_DUPLICATE"),
            (("CASE-007", "CASE-008"), "INSUFFICIENT_INFORMATION")
        ]:
            self.assertEqual(gold_pairs[p_key]["gold_relationship"], exp_rel)

    # --------------------------------------------------------------------------
    # 7. Duplicate Sample Weighting Warning
    # --------------------------------------------------------------------------
    def test_duplicate_sample_weighting_warning(self):
        """Verifies duplicate evaluation includes the mandatory stratified sampling warning."""
        gold_pairs = {
            ("CASE-001", "CASE-002"): {"gold_relationship": "ACTIONABLE_DUPLICATE"},
            ("CASE-003", "CASE-004"): {"gold_relationship": "NOT_DUPLICATE"}
        }
        model_preds = {
            ("CASE-001", "CASE-002"): "ACTIONABLE_DUPLICATE",
            ("CASE-003", "CASE-004"): "NOT_DUPLICATE"
        }
        pair_strata = {
            ("CASE-001", "CASE-002"): "STRATUM_1_HIGH_LEXICAL_CANDIDATE",
            ("CASE-003", "CASE-004"): "STRATUM_2_SAME_DEPT_CONTROL"
        }

        res = evaluate_duplicates(gold_pairs, model_preds, pair_strata)
        self.assertEqual(res["status"], "VALID")
        self.assertIn("scientific_sampling_warning", res)
        self.assertEqual(res["scientific_sampling_warning"], DUPLICATE_SAMPLE_WEIGHTING_WARNING)
        self.assertIn("population_weighted_estimates", res)
        self.assertIn("raw_sample_metrics", res)

    # --------------------------------------------------------------------------
    # 8. Paired Bootstrap Reproducibility
    # --------------------------------------------------------------------------
    def test_paired_bootstrap_reproducibility(self):
        """Verifies paired non-parametric bootstrap is deterministic under fixed seed."""
        gold = [10, 25, 45, 60, 75, 90, 30, 50, 80, 20]
        mpi = [12, 28, 40, 62, 70, 88, 35, 55, 78, 22]
        base = [15, 20, 50, 55, 65, 80, 40, 45, 85, 30]

        res1 = paired_bootstrap_comparison(gold, mpi, base, B=500, seed=42)
        res2 = paired_bootstrap_comparison(gold, mpi, base, B=500, seed=42)

        self.assertEqual(res1["delta_rho_observed"], res2["delta_rho_observed"])
        self.assertEqual(res1["bootstrap_ci_95"], res2["bootstrap_ci_95"])
        self.assertEqual(res1["empirical_p_value"], res2["empirical_p_value"])

    # --------------------------------------------------------------------------
    # 9. No Leakage from Ground-Truth / Reference Fields
    # --------------------------------------------------------------------------
    def test_no_leakage_from_ground_truth_fields(self):
        """Verifies that expert reference synthesis strictly relies on reviewer annotations."""
        # Simulated payload with forbidden keys attached
        tainted_triage = {
            "CASE-005": {
                "EXPERT_01": {
                    "expert_priority_tier": "STANDARD",
                    "expert_priority_score_estimate": 45,
                    "Complaint_Group_ID": 999,  # forbidden
                    "Severity": "Urgent"         # forbidden
                }
            }
        }
        gold = build_gold_standard(tainted_triage)
        rec = gold["CASE-005"]

        # Gold tier must follow the expert's explicitly provided tier, not 'Urgent'
        self.assertEqual(rec["gold_tier"], "STANDARD")
        self.assertNotEqual(rec["gold_tier"], "URGENT")

    # --------------------------------------------------------------------------
    # 10. No Fabricated Result Generation
    # --------------------------------------------------------------------------
    def test_no_fabricated_result_generation(self):
        """Verifies that no output files are written to disk when run without expert data."""
        empty_dir = os.path.join(self.temp_dir, "empty_input")
        out_dir = os.path.join(self.temp_dir, "results_output")
        os.makedirs(empty_dir, exist_ok=True)

        run_expert_analysis_pipeline(submissions_dir=empty_dir, output_dir=out_dir)
        self.assertFalse(os.path.exists(out_dir))


if __name__ == "__main__":
    unittest.main()
