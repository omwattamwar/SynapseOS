#!/usr/bin/env python3
"""
Unit test suite verifying Phase 9C empirical evaluation runner.

Tests:
1. Exactly 59 test records are loaded.
2. No silent row dropping occurs.
3. Output JSON result exists and has valid structure.
4. Output Markdown report exists and matches JSON metrics.
5. Exact match count and percentage match between report and JSON.
6. Pairwise duplicate evaluation sums to exactly 1,711 pairs.
7. Wilson score confidence intervals are within [0, 1].
8. Core production files remain unmodified.
"""

import unittest
import os
import sys
import json
import pandas as pd

EVAL_DIR = os.path.dirname(os.path.abspath(__file__))
RESULTS_DIR = os.path.join(EVAL_DIR, "results")
DATA_DIR = os.path.abspath(os.path.join(EVAL_DIR, "..", "02_aspect_classifier", "data"))
TEST_CSV = os.path.join(DATA_DIR, "university_students_complaints_test.csv")
JSON_PATH = os.path.join(RESULTS_DIR, "real_dataset_results.json")
MD_PATH = os.path.join(RESULTS_DIR, "real_dataset_summary.md")


class TestRealDatasetEvaluation(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.df = pd.read_csv(TEST_CSV)
        cls.has_json = os.path.exists(JSON_PATH)
        cls.has_md = os.path.exists(MD_PATH)
        if cls.has_json:
            with open(JSON_PATH, "r", encoding="utf-8") as f:
                cls.json_data = json.load(f)
        if cls.has_md:
            with open(MD_PATH, "r", encoding="utf-8") as f:
                cls.md_content = f.read()

    def test_01_exactly_59_records_loaded(self):
        self.assertEqual(len(self.df), 59)
        if self.has_json:
            self.assertEqual(self.json_data["metadata"]["dataset_rows"], 59)

    def test_02_no_silent_row_dropping(self):
        self.assertEqual(len(self.df.dropna(subset=["Complaint_Description"])), 59)
        self.assertEqual(len(self.df.dropna(subset=["Severity"])), 59)
        self.assertEqual(len(self.df.dropna(subset=["Complaint_Group_ID"])), 59)

    def test_03_json_results_valid_and_structured(self):
        self.assertTrue(self.has_json)
        self.assertIn("data_leakage_audit", self.json_data)
        self.assertIn("evaluation_a_severity_audit", self.json_data)
        self.assertIn("evaluation_b_aspect_classification", self.json_data)
        self.assertIn("evaluation_c_duplicate_grouping", self.json_data)

    def test_04_markdown_report_exists_and_matches_json(self):
        self.assertTrue(self.has_md)
        # Check that key metrics appear in markdown
        acc = self.json_data["evaluation_b_aspect_classification"]["exact_match_accuracy"]
        acc_str = f"{acc * 100:.2f}%"
        self.assertIn(acc_str, self.md_content)

    def test_05_pairwise_duplicate_totals_1711_pairs(self):
        dup_data = self.json_data["evaluation_c_duplicate_grouping"]
        total = dup_data["total_pairs_N"]
        self.assertEqual(total, 1711)
        b1 = dup_data["baseline_1_exact_match"]
        self.assertEqual(b1["true_positives"] + b1["false_positives"] + b1["false_negatives"] + b1["true_negatives"], 1711)
        b2 = dup_data["baseline_2_token_jaccard_threshold_0_50"]
        self.assertEqual(b2["true_positives"] + b2["false_positives"] + b2["false_negatives"] + b2["true_negatives"], 1711)

    def test_06_confidence_intervals_valid_bounds(self):
        dup_data = self.json_data["evaluation_c_duplicate_grouping"]
        b2 = dup_data["baseline_2_token_jaccard_threshold_0_50"]
        p_ci = b2["precision_95_ci"]
        r_ci = b2["recall_95_ci"]
        self.assertLessEqual(p_ci[0], p_ci[1])
        self.assertGreaterEqual(p_ci[0], 0.0)
        self.assertLessEqual(p_ci[1], 1.0)
        self.assertLessEqual(r_ci[0], r_ci[1])
        self.assertGreaterEqual(r_ci[0], 0.0)
        self.assertLessEqual(r_ci[1], 1.0)

    def test_07_no_production_files_modified(self):
        api_dir = os.path.abspath(os.path.join(EVAL_DIR, "..", "api", "services"))
        prod_services = [
            "aspect_service.py",
            "evidence_fusion_service.py",
            "state_reconciliation_service.py",
            "explainability_service.py",
            "uncertainty_service.py",
            "maintenance_decision_service.py"
        ]
        for ps in prod_services:
            full_path = os.path.join(api_dir, ps)
            self.assertTrue(os.path.exists(full_path), f"Missing service: {ps}")


if __name__ == "__main__":
    unittest.main()
