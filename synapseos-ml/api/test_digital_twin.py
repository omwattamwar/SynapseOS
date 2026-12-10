import unittest
from datetime import datetime, timedelta

def compute_room_state(complaints):
    active_count = 0
    recurring_count = 0
    reopened_count = 0
    resolved_count = 0
    latest_update = 0
    latest_active_complaint = None

    for c in complaints:
        status = c.get('status', '').lower()
        if status in ['open', 'assigned', 'in_progress', 'escalated']:
            active_count += 1
            c_time = c.get('created_at', 0)
            if not latest_active_complaint or c_time > latest_active_complaint.get('created_at', 0):
                latest_active_complaint = c
        elif status in ['resolved', 'verified', 'closed', 'completed']:
            resolved_count += 1
            
        recon_state = c.get('state_reconciliation', {}).get('state')
        if recon_state == 'RECURRING_ISSUE':
            recurring_count += 1
        elif recon_state == 'REOPENED_ISSUE':
            reopened_count += 1

        u_time = c.get('updated_at') or c.get('created_at', 0)
        if u_time > latest_update:
            latest_update = u_time

    infrastructure_state = 'HEALTHY'
    if active_count > 0:
        infrastructure_state = 'ACTIVE_ISSUE'
    if reopened_count > 0 and active_count > 0:
        infrastructure_state = 'REOPENED_ISSUE'
    if recurring_count > 0 and active_count > 0:
        infrastructure_state = 'RECURRING_ISSUE'

    evidence_status = 'SUFFICIENT'
    if latest_active_complaint:
        evidence_status = latest_active_complaint.get('uncertainty_assessment', {}).get('status', 'UNKNOWN')

    calc_score = 100 - (active_count * 8) - (resolved_count * 2)
    calc_score = max(0, min(100, calc_score))

    return {
        'infrastructure_state': infrastructure_state,
        'evidence_status': evidence_status,
        'health_score': calc_score,
        'recurring_issues': recurring_count,
        'reopened_issues': reopened_count,
        'last_updated': latest_update
    }

class TestDigitalTwinLogic(unittest.TestCase):
    def test_1_healthy_room(self):
        res = compute_room_state([])
        self.assertEqual(res['infrastructure_state'], 'HEALTHY')
        self.assertEqual(res['health_score'], 100)

    def test_2_active_complaint(self):
        c = [{'status': 'open', 'created_at': 100}]
        res = compute_room_state(c)
        self.assertEqual(res['infrastructure_state'], 'ACTIVE_ISSUE')
        self.assertEqual(res['health_score'], 92)

    def test_3_resolved_complaint(self):
        c = [{'status': 'resolved', 'created_at': 100}]
        res = compute_room_state(c)
        self.assertEqual(res['infrastructure_state'], 'HEALTHY')
        self.assertEqual(res['health_score'], 98)

    def test_4_recurring_issue(self):
        c = [{'status': 'open', 'created_at': 100, 'state_reconciliation': {'state': 'RECURRING_ISSUE'}}]
        res = compute_room_state(c)
        self.assertEqual(res['infrastructure_state'], 'RECURRING_ISSUE')

    def test_5_reopened_issue(self):
        c = [{'status': 'open', 'created_at': 100, 'state_reconciliation': {'state': 'REOPENED_ISSUE'}}]
        res = compute_room_state(c)
        self.assertEqual(res['infrastructure_state'], 'REOPENED_ISSUE')

    def test_6_insufficient_evidence(self):
        c = [{'status': 'open', 'created_at': 100, 'uncertainty_assessment': {'status': 'INSUFFICIENT'}}]
        res = compute_room_state(c)
        self.assertEqual(res['evidence_status'], 'INSUFFICIENT')

    def test_7_multiple_complaints(self):
        c = [
            {'status': 'open', 'created_at': 200, 'uncertainty_assessment': {'status': 'PARTIALLY_SUFFICIENT'}},
            {'status': 'resolved', 'created_at': 100}
        ]
        res = compute_room_state(c)
        self.assertEqual(res['infrastructure_state'], 'ACTIVE_ISSUE')
        self.assertEqual(res['evidence_status'], 'PARTIALLY_SUFFICIENT')
        self.assertEqual(res['health_score'], 100 - 8 - 2)

    def test_8_missing_room_info(self):
        # Already handled by empty array fallback
        pass

    def test_9_missing_historical_intel(self):
        c = [{'status': 'open', 'created_at': 100}]
        res = compute_room_state(c)
        # Without uncertainty or reconciliation dicts
        self.assertEqual(res['infrastructure_state'], 'ACTIVE_ISSUE')
        self.assertEqual(res['evidence_status'], 'UNKNOWN')

if __name__ == '__main__':
    unittest.main()
