import unittest
from services.state_reconciliation_service import StateReconciliationService

class TestReconciliation(unittest.TestCase):
    def setUp(self):
        self.service = StateReconciliationService()

    def test_1_new_issue(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Pipe Leakage", "status": "open", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "NEW_ISSUE")
        self.assertEqual(res["matched_complaints"], [])

    def test_2_active_same_loc_cat(self):
        # EXISTING_ISSUE
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "EXISTING_ISSUE")
        self.assertEqual(res["matched_complaints"], ["c1"])

    def test_3_possible_duplicate(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R2"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "POSSIBLE_DUPLICATE")
        self.assertEqual(res["matched_complaints"], ["c1"])

    def test_4_existing_issue(self):
        new_ctx = {"category": "Electrical Fault", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c2", "category": "Electrical Fault", "status": "in_progress", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "EXISTING_ISSUE")

    def test_5_resolved_reopened(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "resolved", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "REOPENED_ISSUE")
        self.assertEqual(res["matched_complaints"], ["c1"])

    def test_6_multiple_historical_recurring(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "resolved", "building_id": "B1", "room_id": "R1"},
            {"id": "c2", "category": "Wall Damage", "status": "verified", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "RECURRING_ISSUE")
        self.assertEqual(len(res["matched_complaints"]), 2)

    def test_7_different_location(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B2", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "NEW_ISSUE")

    def test_8_different_category(self):
        new_ctx = {"category": "Pipe Leakage", "building_id": "B1", "room_id": "R1"}
        history = [
            {"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}
        ]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "NEW_ISSUE")

    def test_9_missing_location(self):
        new_ctx = {"category": "Wall Damage"}
        history = []
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "INSUFFICIENT_CONTEXT")

    def test_10_no_history(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1"}
        history = []
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "NEW_ISSUE")

    def test_11_insufficient_context(self):
        new_ctx = {"building_id": "B1", "room_id": "R1"} # missing category
        history = [{"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(res["state"], "INSUFFICIENT_CONTEXT")

    def test_12_failure_safety(self):
        # Empty dict should not crash, returns INSUFFICIENT_CONTEXT
        res = self.service.reconcile({}, [])
        self.assertEqual(res["state"], "INSUFFICIENT_CONTEXT")

    def test_13_existing_complaint_fields_unchanged(self):
        new_ctx = {"category": "Wall Damage", "building_id": "B1", "room_id": "R1", "ai_severity": "HIGH"}
        history = [{"id": "c1", "category": "Wall Damage", "status": "open", "building_id": "B1", "room_id": "R1"}]
        res = self.service.reconcile(new_ctx, history)
        self.assertEqual(new_ctx["ai_severity"], "HIGH")
        self.assertEqual(res["state"], "EXISTING_ISSUE")

if __name__ == "__main__":
    unittest.main()
