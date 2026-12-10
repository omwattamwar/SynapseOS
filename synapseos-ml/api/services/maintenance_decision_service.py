"""
Phase 8: Evidence-Grounded Maintenance Decision Support Service

Deterministic, explainable, testable.
No AI/ML model. Consumes already-existing complaint evidence.

MPI Formula:
  raw_score = severity_score + sla_score + state_score + room_condition_score
  final_score = clamp(raw_score, 0, 100)

Priority Tiers:
  80-100 → URGENT
  60-79  → HIGH
  40-59  → STANDARD
  0-39   → ROUTINE

SLA Urgency (max +25):
  overdue              → +25
  <=2h remaining       → +20
  <=6h remaining       → +15
  <=24h remaining      → +10
  <=48h remaining      → +5
  >48h or missing      → +0

State Modifiers:
  RECURRING_ISSUE      → +20
  REOPENED_ISSUE       → +15
  POSSIBLE_DUPLICATE   → -10
  NEW_ISSUE / EXISTING_ISSUE / other → +0

Room Condition:
  health_score < 50    → +15
  health_score >= 50 or unavailable → +0
"""

from datetime import datetime, timezone


class MaintenanceDecisionService:

    SEVERITY_SCORES = {
        'CRITICAL': 40,
        'HIGH': 30,
        'MEDIUM': 20,
        'LOW': 10,
    }

    STATE_MODIFIERS = {
        'RECURRING_ISSUE': 20,
        'REOPENED_ISSUE': 15,
        'POSSIBLE_DUPLICATE': -10,
        'NEW_ISSUE': 0,
        'EXISTING_ISSUE': 0,
        'INSUFFICIENT_CONTEXT': 0,
    }

    TIER_THRESHOLDS = [
        (80, 'URGENT'),
        (60, 'HIGH'),
        (40, 'STANDARD'),
        (0, 'ROUTINE'),
    ]

    def evaluate(self, complaint: dict, current_time_iso: str = None) -> dict:
        """
        Compute maintenance decision support from existing complaint evidence.

        Args:
            complaint: dict containing existing Firestore complaint fields.
            current_time_iso: ISO timestamp for "now". If None, uses actual current time.

        Returns:
            dict with priority, driving_factors, guidance, evidence_status, sla_status.
        """
        try:
            now = datetime.fromisoformat(current_time_iso.replace('Z', '+00:00')) if current_time_iso else datetime.now(timezone.utc)
        except Exception:
            now = datetime.now(timezone.utc)

        factors = []
        guidance = []

        # --- 1. Severity Score ---
        severity_raw = (complaint.get('ai_severity') or complaint.get('severity') or 'MEDIUM').upper()
        severity_score = self.SEVERITY_SCORES.get(severity_raw, 20)
        factors.append(f"{severity_raw} severity (+{severity_score})")

        # --- 2. SLA Urgency Score ---
        sla_score = 0
        sla_status = {}
        sla_deadline_str = complaint.get('sla_deadline')

        if sla_deadline_str:
            try:
                deadline = datetime.fromisoformat(str(sla_deadline_str).replace('Z', '+00:00'))
                if deadline.tzinfo is None:
                    deadline = deadline.replace(tzinfo=timezone.utc)
                if now.tzinfo is None:
                    now = now.replace(tzinfo=timezone.utc)

                remaining_seconds = (deadline - now).total_seconds()
                remaining_hours = remaining_seconds / 3600

                if remaining_seconds <= 0:
                    sla_score = 25
                    overdue_hours = abs(remaining_hours)
                    factors.append(f"SLA overdue by {overdue_hours:.1f}h (+25)")
                    sla_status = {
                        'state': 'OVERDUE',
                        'overdue_hours': round(overdue_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
                elif remaining_hours <= 2:
                    sla_score = 20
                    factors.append(f"SLA deadline within 2h ({remaining_hours:.1f}h remaining) (+20)")
                    sla_status = {
                        'state': 'CRITICAL_WINDOW',
                        'remaining_hours': round(remaining_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
                elif remaining_hours <= 6:
                    sla_score = 15
                    factors.append(f"SLA deadline within 6h ({remaining_hours:.1f}h remaining) (+15)")
                    sla_status = {
                        'state': 'NEAR_DEADLINE',
                        'remaining_hours': round(remaining_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
                elif remaining_hours <= 24:
                    sla_score = 10
                    factors.append(f"SLA deadline within 24h ({remaining_hours:.1f}h remaining) (+10)")
                    sla_status = {
                        'state': 'APPROACHING',
                        'remaining_hours': round(remaining_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
                elif remaining_hours <= 48:
                    sla_score = 5
                    factors.append(f"SLA deadline within 48h ({remaining_hours:.1f}h remaining) (+5)")
                    sla_status = {
                        'state': 'NORMAL',
                        'remaining_hours': round(remaining_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
                else:
                    sla_score = 0
                    factors.append(f"SLA deadline in {remaining_hours:.1f}h (+0)")
                    sla_status = {
                        'state': 'NORMAL',
                        'remaining_hours': round(remaining_hours, 1),
                        'deadline': str(sla_deadline_str)
                    }
            except Exception:
                sla_score = 0
                sla_status = {'state': 'UNAVAILABLE', 'reason': 'Could not parse SLA deadline.'}
                factors.append("SLA deadline could not be parsed (+0)")
        else:
            sla_score = 0
            sla_status = {'state': 'UNAVAILABLE', 'reason': 'Current SLA deadline unavailable.'}
            factors.append("SLA deadline unavailable (+0)")

        # --- 3. State Reconciliation Score ---
        state_recon = complaint.get('state_reconciliation') or {}
        recon_state = state_recon.get('state', '')
        state_score = self.STATE_MODIFIERS.get(recon_state, 0)

        if recon_state == 'RECURRING_ISSUE':
            factors.append(f"Recurring issue at this location (+20)")
            guidance.append("Perform root-cause inspection before closing the repair. Past repairs did not permanently resolve this issue.")
        elif recon_state == 'REOPENED_ISSUE':
            factors.append(f"Previously reopened issue (+15)")
            guidance.append("Review the previous resolution history before beginning repair.")
        elif recon_state == 'POSSIBLE_DUPLICATE':
            factors.append(f"Possible duplicate of existing complaint (-10)")
            guidance.append("Verify whether this is a distinct issue or a duplicate report before commencing work.")
        elif recon_state:
            factors.append(f"State: {recon_state} (+0)")

        # --- 4. Room Condition Score ---
        room_health = complaint.get('room_health_score')
        room_condition_score = 0

        if room_health is not None:
            try:
                room_health_val = float(room_health)
                if room_health_val < 50:
                    room_condition_score = 15
                    factors.append(f"Room health below 50 ({room_health_val}) (+15)")
                    guidance.append("Room has degraded infrastructure health. Inspect surrounding infrastructure during repair.")
                else:
                    factors.append(f"Room health adequate ({room_health_val}) (+0)")
            except (ValueError, TypeError):
                factors.append("Room health unavailable (+0)")
        else:
            factors.append("Room health unavailable (+0)")

        # --- 5. Compute Final Score ---
        raw_score = severity_score + sla_score + state_score + room_condition_score
        final_score = max(0, min(100, raw_score))

        # --- 6. Determine Tier ---
        tier = 'ROUTINE'
        for threshold, tier_name in self.TIER_THRESHOLDS:
            if final_score >= threshold:
                tier = tier_name
                break

        # --- 7. Evidence / Uncertainty Status ---
        uncertainty = complaint.get('uncertainty_assessment') or {}
        evidence_status_raw = uncertainty.get('status', 'UNKNOWN')

        evidence_assessment = {
            'status': evidence_status_raw,
            'description': ''
        }

        if evidence_status_raw == 'INSUFFICIENT':
            evidence_assessment['description'] = 'Available evidence is insufficient to fully support the reported condition.'
            guidance.append("Obtain additional on-site evidence before confirming the reported condition.")
        elif evidence_status_raw == 'CONFLICTING':
            evidence_assessment['description'] = 'Available evidence contains conflicting signals across sources.'
            guidance.append("Review conflicting evidence across AI and visual sources before proceeding.")
        elif evidence_status_raw == 'PARTIALLY_SUFFICIENT':
            evidence_assessment['description'] = 'Evidence is partially available. Some context is missing.'
            guidance.append("Note that secondary evidence is missing. Verify reported details on-site.")
            factors.append("Evidence is partially sufficient")
        elif evidence_status_raw == 'SUFFICIENT':
            evidence_assessment['description'] = 'Evidence sufficient for current decision-support rules.'
        else:
            evidence_assessment['description'] = 'Evidence status unknown.'

        # --- 8. Category-Level Guidance ---
        category = (complaint.get('category') or '').lower()
        if 'pipe' in category or 'leak' in category or 'plumb' in category:
            guidance.append("Inspect plumbing connections and joints. Check for water damage to surrounding surfaces.")
        elif 'electr' in category or 'light' in category or 'wire' in category:
            guidance.append("Ensure electrical isolation before inspection. Check circuit breaker and wiring condition.")
        elif 'fan' in category or 'ac' in category or 'hvac' in category:
            guidance.append("Inspect mechanical components and filters. Check thermostat and electrical connections.")
        elif 'wall' in category or 'ceiling' in category or 'civil' in category:
            guidance.append("Inspect structural integrity. Check for moisture ingress or load-bearing damage.")
        elif 'furniture' in category or 'door' in category:
            guidance.append("Inspect hardware and structural joints. Assess whether repair or replacement is appropriate.")
        elif 'lab' in category or 'pc' in category or 'wi-fi' in category or 'wifi' in category or 'network' in category:
            guidance.append("Check connectivity, power supply, and hardware diagnostics before software troubleshooting.")

        return {
            'priority': {
                'score': final_score,
                'tier': tier,
                'raw_score': raw_score,
                'components': {
                    'severity': severity_score,
                    'sla_urgency': sla_score,
                    'state_modifier': state_score,
                    'room_condition': room_condition_score
                }
            },
            'driving_factors': factors,
            'evidence_assessment': evidence_assessment,
            'sla_status': sla_status,
            'guidance': guidance,
            'human_review_required': True,
            'notice': 'Recommendation — human review required. This is a decision-support tool, not an autonomous action system.'
        }
