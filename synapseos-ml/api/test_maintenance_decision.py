import unittest
from datetime import datetime, timedelta, timezone
from services.maintenance_decision_service import MaintenanceDecisionService

svc = MaintenanceDecisionService()

def _now_iso():
    return datetime.now(timezone.utc).isoformat()

def _deadline(hours_from_now):
    return (datetime.now(timezone.utc) + timedelta(hours=hours_from_now)).isoformat()

class TestMaintenanceDecision(unittest.TestCase):

    # --- Severity Tests ---
    def test_01_critical_severity(self):
        r = svc.evaluate({'ai_severity': 'CRITICAL'})
        self.assertEqual(r['priority']['components']['severity'], 40)

    def test_02_high_severity(self):
        r = svc.evaluate({'ai_severity': 'HIGH'})
        self.assertEqual(r['priority']['components']['severity'], 30)

    def test_03_medium_severity(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM'})
        self.assertEqual(r['priority']['components']['severity'], 20)

    def test_04_low_severity(self):
        r = svc.evaluate({'ai_severity': 'LOW'})
        self.assertEqual(r['priority']['components']['severity'], 10)

    # --- SLA Tests ---
    def test_05_overdue_sla(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'sla_deadline': _deadline(-5)})
        self.assertEqual(r['priority']['components']['sla_urgency'], 25)
        self.assertEqual(r['sla_status']['state'], 'OVERDUE')

    def test_06_near_deadline_sla(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'sla_deadline': _deadline(1)})
        self.assertEqual(r['priority']['components']['sla_urgency'], 20)

    def test_07_normal_sla(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'sla_deadline': _deadline(100)})
        self.assertEqual(r['priority']['components']['sla_urgency'], 0)

    def test_08_missing_sla(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM'})
        self.assertEqual(r['priority']['components']['sla_urgency'], 0)
        self.assertEqual(r['sla_status']['state'], 'UNAVAILABLE')

    # --- State Reconciliation Tests ---
    def test_09_recurring_issue(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'state_reconciliation': {'state': 'RECURRING_ISSUE'}})
        self.assertEqual(r['priority']['components']['state_modifier'], 20)

    def test_10_reopened_issue(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'state_reconciliation': {'state': 'REOPENED_ISSUE'}})
        self.assertEqual(r['priority']['components']['state_modifier'], 15)

    def test_11_possible_duplicate(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'state_reconciliation': {'state': 'POSSIBLE_DUPLICATE'}})
        self.assertEqual(r['priority']['components']['state_modifier'], -10)

    # --- Room Health Tests ---
    def test_12_room_health_below_50(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'room_health_score': 30})
        self.assertEqual(r['priority']['components']['room_condition'], 15)

    def test_13_room_health_above_50(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'room_health_score': 80})
        self.assertEqual(r['priority']['components']['room_condition'], 0)

    # --- Evidence / Uncertainty Tests ---
    def test_14_insufficient_evidence(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'uncertainty_assessment': {'status': 'INSUFFICIENT'}})
        self.assertEqual(r['evidence_assessment']['status'], 'INSUFFICIENT')
        self.assertTrue(any('additional on-site evidence' in g for g in r['guidance']))

    def test_15_conflicting_evidence(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'uncertainty_assessment': {'status': 'CONFLICTING'}})
        self.assertEqual(r['evidence_assessment']['status'], 'CONFLICTING')
        self.assertTrue(any('conflicting evidence' in g.lower() for g in r['guidance']))

    def test_16_partially_sufficient_evidence(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'uncertainty_assessment': {'status': 'PARTIALLY_SUFFICIENT'}})
        self.assertEqual(r['evidence_assessment']['status'], 'PARTIALLY_SUFFICIENT')

    def test_17_sufficient_evidence(self):
        r = svc.evaluate({'ai_severity': 'MEDIUM', 'uncertainty_assessment': {'status': 'SUFFICIENT'}})
        self.assertEqual(r['evidence_assessment']['status'], 'SUFFICIENT')
        self.assertIn('sufficient for current decision-support rules', r['evidence_assessment']['description'].lower())

    # --- Clamping Tests ---
    def test_18_score_clamps_to_0(self):
        # LOW (10) + POSSIBLE_DUPLICATE (-10) = 0 at minimum
        r = svc.evaluate({'ai_severity': 'LOW', 'state_reconciliation': {'state': 'POSSIBLE_DUPLICATE'}})
        self.assertGreaterEqual(r['priority']['score'], 0)

    def test_19_score_clamps_to_100(self):
        # CRITICAL (40) + overdue (25) + RECURRING (20) + room<50 (15) = 100
        r = svc.evaluate({
            'ai_severity': 'CRITICAL',
            'sla_deadline': _deadline(-10),
            'state_reconciliation': {'state': 'RECURRING_ISSUE'},
            'room_health_score': 20
        })
        self.assertLessEqual(r['priority']['score'], 100)
        self.assertEqual(r['priority']['score'], 100)
        self.assertEqual(r['priority']['tier'], 'URGENT')

    # --- Determinism Test ---
    def test_20_deterministic(self):
        payload = {
            'ai_severity': 'HIGH',
            'sla_deadline': _deadline(10),
            'state_reconciliation': {'state': 'NEW_ISSUE'},
            'room_health_score': 70,
            'uncertainty_assessment': {'status': 'SUFFICIENT'}
        }
        now = _now_iso()
        r1 = svc.evaluate(payload, now)
        r2 = svc.evaluate(payload, now)
        self.assertEqual(r1['priority']['score'], r2['priority']['score'])
        self.assertEqual(r1['priority']['tier'], r2['priority']['tier'])
        self.assertEqual(r1['driving_factors'], r2['driving_factors'])

    # --- Missing Fields Test ---
    def test_21_missing_optional_fields(self):
        r = svc.evaluate({})
        self.assertIn('priority', r)
        self.assertIn('score', r['priority'])
        self.assertIn('tier', r['priority'])
        self.assertTrue(r['human_review_required'])

    # --- No Fabricated Guidance Test ---
    def test_22_no_fabricated_tools_parts(self):
        r = svc.evaluate({'ai_severity': 'HIGH', 'category': 'Pipe Leakage'})
        for g in r['guidance']:
            self.assertNotIn('replace with part #', g.lower())
            self.assertNotIn('order from vendor', g.lower())
            self.assertNotIn('use tool model', g.lower())

if __name__ == '__main__':
    unittest.main()
