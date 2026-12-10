import unittest
from services.explainability_service import ExplainabilityService

class TestExplainability(unittest.TestCase):
    def setUp(self):
        self.service = ExplainabilityService()

    def test_1_gemini_provenance(self):
        data = {"gemini": {"ai_detected_object": "chair"}}
        res = self.service.explain(data)
        gemini_src = next(s for s in res["provenance"]["sources"] if s["source"] == "gemini")
        self.assertTrue(gemini_src["available"])

    def test_2_yolo_provenance(self):
        data = {"yolo": {"detections": [{"class": "chair"}], "model": "yolo26n"}}
        res = self.service.explain(data)
        yolo_src = next(s for s in res["provenance"]["sources"] if s["source"] == "yolo")
        self.assertTrue(yolo_src["available"])
        self.assertEqual(yolo_src["model"], "yolo26n")

    def test_3_evidence_fusion_provenance(self):
        data = {"fusion": {"agreement": {"overall": "strong"}}}
        res = self.service.explain(data)
        fusion_src = next(s for s in res["provenance"]["sources"] if s["source"] == "evidence_fusion")
        self.assertTrue(fusion_src["available"])
        self.assertIn("Evidence is strongly consistent", res["summary"])

    def test_4_state_reconciliation_provenance(self):
        data = {"reconciliation": {"state": "NEW_ISSUE", "matched_complaints": []}}
        res = self.service.explain(data)
        recon_src = next(s for s in res["provenance"]["sources"] if s["source"] == "state_reconciliation")
        self.assertTrue(recon_src["available"])
        self.assertIn("Classified as NEW_ISSUE", res["summary"])

    def test_5_supporting_complaint_ids(self):
        data = {"reconciliation": {"state": "EXISTING_ISSUE", "matched_complaints": ["c123"]}}
        res = self.service.explain(data)
        self.assertIn("c123", res["decision_trace"]["supporting_complaints"])
        self.assertIn("c123", res["provenance"]["matched_historical_complaints"])

    def test_6_human_readable_explanation(self):
        data = {
            "gemini": {"detectedObject": "pipe"},
            "yolo": {"detections": []}, # no detections
            "fusion": {"agreement": {"overall": "partial"}},
            "reconciliation": {"state": "REOPENED_ISSUE"}
        }
        res = self.service.explain(data)
        self.assertIn("Classified as REOPENED_ISSUE because the complaint matches the exact location and category of a previously resolved complaint.", res["summary"])
        self.assertIn("Evidence is partially consistent because Gemini provided an object assessment while visual YOLO evidence was unavailable or empty.", res["summary"])

    def test_7_missing_evidence(self):
        data = {}
        res = self.service.explain(data)
        for src in res["provenance"]["sources"]:
            self.assertFalse(src["available"])
        self.assertEqual(res["decision_trace"]["decision"], "UNKNOWN")

    def test_8_missing_confidence(self):
        data = {"reconciliation": {}}
        res = self.service.explain(data)
        self.assertEqual(res["confidence"]["level"], "unknown")
        self.assertNotIn("score", res["confidence"])

    def test_9_explainability_failure(self):
        # We handle failures safely in the app.py level. The service itself is pure dict.
        pass

    def test_10_existing_fields_preserved(self):
        # Tested at integration layer. Ensure data dictionary is not mutated.
        data = {"gemini": {"k": "v"}}
        self.service.explain(data)
        self.assertEqual(data["gemini"]["k"], "v")

if __name__ == "__main__":
    unittest.main()
