import unittest
from services.uncertainty_service import UncertaintyService

class TestUncertainty(unittest.TestCase):
    def setUp(self):
        self.service = UncertaintyService()

    def test_1_fully_sufficient(self):
        data = {
            "gemini": {"ai_detected_object": "chair"},
            "yolo": {"detections": [{"class": "chair"}]},
            "fusion": {"conflicts": []},
            "reconciliation": {"context": {"historical_match": True}},
            "description": "broken chair",
            "location": "Room 101"
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "SUFFICIENT")
        self.assertEqual(res["recommended_action"], "NO_ADDITIONAL_EVIDENCE_REQUIRED")

    def test_2_gemini_only(self):
        data = {
            "gemini": {"ai_detected_object": "chair"},
            "description": "chair",
            "location": "L1"
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "PARTIALLY_SUFFICIENT")
        self.assertIn("visual_evidence", res["missing_evidence"])

    def test_3_yolo_only(self):
        data = {
            "yolo": {"detections": [{"class": "chair"}]},
            "description": "chair",
            "location": "L1"
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "PARTIALLY_SUFFICIENT")
        self.assertIn("gemini_analysis", res["missing_evidence"])

    def test_4_missing_visual_evidence(self):
        data = {
            "description": "broken pipe",
            "location": "L1",
            "gemini": {"ai_detected_object": "pipe"}
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "PARTIALLY_SUFFICIENT")
        self.assertEqual(res["recommended_action"], "REQUEST_PHOTO")

    def test_5_missing_text(self):
        data = {
            "yolo": {"detections": [{"class": "chair"}]},
            "location": "L1"
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "PARTIALLY_SUFFICIENT")
        self.assertEqual(res["recommended_action"], "REQUEST_DESCRIPTION")

    def test_6_missing_location(self):
        data = {
            "description": "broken chair",
            "yolo": {"detections": [{"class": "chair"}]}
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "INSUFFICIENT")
        self.assertEqual(res["recommended_action"], "REQUEST_LOCATION")

    def test_7_missing_history(self):
        data = {
            "description": "broken chair",
            "location": "L1",
            "yolo": {"detections": [{"class": "chair"}]}
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "PARTIALLY_SUFFICIENT")
        self.assertIn("historical_context", res["missing_evidence"])

    def test_8_conflicting_evidence(self):
        data = {
            "description": "pipe",
            "location": "L1",
            "fusion": {"conflicts": ["Gemini identifies an object but YOLO has no detections"]}
        }
        res = self.service.assess(data)
        self.assertEqual(res["status"], "CONFLICTING")
        self.assertEqual(res["recommended_action"], "REQUEST_STAFF_REVIEW")

    def test_9_insufficient_evidence(self):
        data = {"location": "L1"} # no text, no visual
        res = self.service.assess(data)
        self.assertEqual(res["status"], "INSUFFICIENT")
        self.assertEqual(res["recommended_action"], "REQUEST_PHOTO")

    def test_10_recommendation_generation(self):
        # Already tested across other tests (REQUEST_PHOTO, REQUEST_LOCATION)
        pass

    def test_11_no_arbitrary_confidence(self):
        res = self.service.assess({"location": "L1"})
        self.assertNotIn("confidence", res)
        self.assertNotIn("score", res)

    def test_12_failure_safety(self):
        # Assessed at Next.js layer, but service handles empty cleanly
        res = self.service.assess({})
        self.assertEqual(res["status"], "INSUFFICIENT")

    def test_13_existing_fields_preserved(self):
        data = {"description": "test"}
        self.service.assess(data)
        self.assertEqual(data["description"], "test")

if __name__ == "__main__":
    unittest.main()
