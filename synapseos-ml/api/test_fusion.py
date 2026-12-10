import unittest
from services.evidence_fusion_service import EvidenceFusionService

class TestEvidenceFusion(unittest.TestCase):
    def setUp(self):
        self.service = EvidenceFusionService()

    def test_1_gemini_only(self):
        data = {
            "text": "broken chair",
            "gemini": {"detectedObject": "chair", "confidence": 90}
        }
        res = self.service.fuse(data)
        self.assertTrue(res["evidence_sources"]["gemini"])
        self.assertFalse(res["evidence_sources"]["yolo"])
        self.assertEqual(res["agreement"]["overall"], "partial")
        self.assertEqual(res["confidence"]["level"], "medium")

    def test_2_yolo_only(self):
        data = {
            "yolo": {"detections": [{"class": "chair"}]}
        }
        res = self.service.fuse(data)
        self.assertFalse(res["evidence_sources"]["gemini"])
        self.assertTrue(res["evidence_sources"]["yolo"])
        self.assertEqual(res["agreement"]["overall"], "partial")

    def test_3_gemini_and_yolo(self):
        data = {
            "gemini": {"detectedObject": "chair", "confidence": 95},
            "yolo": {"detections": [{"class": "chair", "confidence": 0.9}]}
        }
        res = self.service.fuse(data)
        self.assertTrue(res["evidence_sources"]["gemini"])
        self.assertTrue(res["evidence_sources"]["yolo"])
        self.assertEqual(res["agreement"]["overall"], "strong")
        self.assertEqual(res["confidence"]["score"], 0.9)

    def test_4_gemini_yolo_disagreement(self):
        # Gemini identifies object, YOLO has no detections
        data = {
            "gemini": {"detectedObject": "chair", "confidence": 90},
            "yolo": {"detections": []} # Visual evidence is empty
        }
        res = self.service.fuse(data)
        self.assertEqual(res["agreement"]["overall"], "conflicting")
        self.assertIn("Gemini identifies an object but YOLO has no detections", res["conflicts"])

        # YOLO identifies objects, Gemini identifies none
        data2 = {
            "gemini": {"detectedObject": None, "confidence": 90},
            "yolo": {"detections": [{"class": "chair"}]}
        }
        res2 = self.service.fuse(data2)
        self.assertEqual(res2["agreement"]["overall"], "conflicting")
        self.assertIn("YOLO detects objects but Gemini identifies no object", res2["conflicts"])

    def test_5_no_visual_evidence(self):
        data = {
            "gemini": {"detectedObject": "chair", "confidence": 95}
        }
        res = self.service.fuse(data)
        # YOLO source is false
        self.assertFalse(res["evidence_sources"]["yolo"])

    def test_6_missing_gemini_confidence(self):
        data = {
            "gemini": {"detectedObject": "chair"} # confidence missing defaults safely
        }
        res = self.service.fuse(data)
        # Should not crash, and shouldn't artificially flag low confidence
        self.assertNotIn("Gemini confidence is low", res["conflicts"])

    def test_7_empty_yolo_detections(self):
        data = {
            "yolo": {"detections": []}
        }
        res = self.service.fuse(data)
        self.assertIn("visual evidence is absent or empty", res["conflicts"])

    def test_8_fusion_failure(self):
        # Trigger 'insufficient_evidence' fallback
        data = {}
        res = self.service.fuse(data)
        self.assertEqual(res.get("status"), "insufficient_evidence")
        self.assertEqual(res["confidence"]["score"], 0.0)

    def test_9_existing_complaint_fields_unchanged(self):
        # The service doesn't mutate input data
        original_gemini = {"ai_severity": "HIGH", "detectedObject": "pipe"}
        data = {"gemini": original_gemini}
        self.service.fuse(data)
        self.assertEqual(data["gemini"]["ai_severity"], "HIGH")
        self.assertEqual(data["gemini"]["detectedObject"], "pipe")

if __name__ == "__main__":
    unittest.main()
