"""
Unit tests for the SLA prediction production inference pipeline.
Validates the one-hot categorical encoding repair in /predict-sla.
"""

import unittest
import json
import math
from datetime import datetime
import pandas as pd

from app import app, transform_sla_input, expected_features, model_sla


class TestSLAInference(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        app.testing = True
        cls.client = app.test_client()

    def test_feature_vector_structure(self):
        """Verifies that transform_sla_input produces the exact expected feature schema."""
        raw_data = {
            "category": "Pipe Leakage",
            "severity": "CRITICAL",
            "damage_score": 60,
            "emergency_score": 70,
            "duplicate_count": 1,
            "room_health_score": 80,
            "building_type": "Laboratory",
            "time_of_year": "Monsoon",
            "is_weekend": 1,
            "technician_workload": 5,
            "department": "Plumbing",
            "material": "metal"
        }
        df_vec = transform_sla_input(raw_data, expected_features)

        self.assertEqual(len(df_vec.columns), 41)
        self.assertListEqual(list(df_vec.columns), expected_features)

        # Check that specific one-hot indicators are correctly activated
        self.assertEqual(df_vec.loc[0, "category_Pipe Leakage"], 1.0)
        self.assertEqual(df_vec.loc[0, "severity_CRITICAL"], 1.0)
        self.assertEqual(df_vec.loc[0, "building_type_Laboratory"], 1.0)
        self.assertEqual(df_vec.loc[0, "time_of_year_Monsoon"], 1.0)
        self.assertEqual(df_vec.loc[0, "department_Plumbing"], 1.0)
        self.assertEqual(df_vec.loc[0, "material_metal"], 1.0)

        # Check numeric fields
        self.assertEqual(df_vec.loc[0, "damage_score"], 60.0)
        self.assertEqual(df_vec.loc[0, "emergency_score"], 70.0)
        self.assertEqual(df_vec.loc[0, "is_weekend"], 1.0)

        # Check unselected indicators remain 0.0
        self.assertEqual(df_vec.loc[0, "category_Wall Damage"], 0.0)
        self.assertEqual(df_vec.loc[0, "severity_LOW"], 0.0)

    def test_four_core_test_cases_non_invariant(self):
        """
        Tests the 4 mandated cases:
        1. Pipe Leakage + CRITICAL
        2. Wall Damage + LOW
        3. Electrical Fault + CRITICAL
        4. Wi-Fi Problem + MEDIUM
        Verifies finite numerical outputs and non-invariant predictions.
        """
        cases = [
            ("Pipe Leakage", "CRITICAL"),
            ("Wall Damage", "LOW"),
            ("Electrical Fault", "CRITICAL"),
            ("Wi-Fi Problem", "MEDIUM")
        ]

        predictions = []
        for cat, sev in cases:
            payload = {
                "category": cat,
                "severity": sev,
                "damage_score": 50,
                "emergency_score": 50,
                "duplicate_count": 0,
                "room_health_score": 75,
                "building_type": "Academic",
                "time_of_year": "Monsoon",
                "is_weekend": 0,
                "technician_workload": 3,
                "material": "unknown"
            }
            res = self.client.post("/predict-sla", json=payload)
            self.assertEqual(res.status_code, 200, f"Failed for {cat} + {sev}: {res.data}")
            data = res.get_json()

            # Contract verification
            self.assertIn("predicted_days", data)
            self.assertIn("sla_hours", data)
            self.assertIn("sla_deadline", data)

            pred_days = data["predicted_days"]
            self.assertIsInstance(pred_days, (int, float))
            self.assertTrue(math.isfinite(pred_days))
            self.assertGreaterEqual(pred_days, 0.5)

            # Check deadline is valid ISO format
            iso_dt = datetime.fromisoformat(data["sla_deadline"])
            self.assertIsNotNone(iso_dt)

            predictions.append(pred_days)

        # Crucial check: Predictions must NOT all be identical (not invariant around 6.7)
        unique_preds = set(predictions)
        self.assertGreater(len(unique_preds), 1, f"Predictions remain invariant! Got: {predictions}")

        # Specific directional check: Critical pipe leak must have shorter SLA than low wall damage
        pipe_crit_days = predictions[0]
        wall_low_days = predictions[1]
        self.assertLess(pipe_crit_days, wall_low_days, "Critical pipe leak should have lower SLA days than low wall damage.")

    def test_unknown_category_fallback(self):
        """Verifies safe handling of unobserved category strings."""
        payload = {
            "category": "Alien Incursion Event",
            "severity": "HIGH",
            "damage_score": 50
        }
        res = self.client.post("/predict-sla", json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(math.isfinite(data["predicted_days"]))

    def test_missing_optional_categorical_value(self):
        """Verifies safe execution when optional fields (material, building_type) are omitted."""
        payload = {
            "category": "Pipe Leakage",
            "severity": "MEDIUM"
        }
        res = self.client.post("/predict-sla", json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(math.isfinite(data["predicted_days"]))
        self.assertGreaterEqual(data["predicted_days"], 0.5)

    def test_missing_payload(self):
        """Verifies 400 error when request body is empty or not JSON."""
        res = self.client.post(
            "/predict-sla",
            data="",
            content_type="application/json"
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("error", data)

    def test_malformed_payload(self):
        """Verifies 400 error when payload is not a dictionary."""
        res = self.client.post("/predict-sla", json=["not", "a", "dictionary"])
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("error", data)

    def test_backward_compatibility_field_presence(self):
        """Verifies that 'sla_days' is included alongside 'predicted_days' for test_api compatibility."""
        payload = {"issue_category": "Electrical"}
        res = self.client.post("/predict-sla", json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn("sla_days", data)
        self.assertIn("predicted_days", data)
        self.assertEqual(data["sla_days"], data["predicted_days"])


if __name__ == "__main__":
    unittest.main()
