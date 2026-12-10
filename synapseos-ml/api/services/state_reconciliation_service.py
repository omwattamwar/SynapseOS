from typing import List, Dict, Any
from datetime import datetime
import dateutil.parser

class StateReconciliationService:
    def reconcile(self, new_context: Dict[str, Any], history: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Reconciles a new complaint against historical complaints.
        """
        # Validate minimal context
        cat = new_context.get("category")
        b_id = new_context.get("building_id")
        f_id = new_context.get("floor_id")
        r_id = new_context.get("room_id")
        
        has_exact_location = bool(b_id and r_id)
        has_broad_location = bool(b_id)
        
        if not cat or not has_broad_location:
            return self._build_result(
                "INSUFFICIENT_CONTEXT", [], False, False, False, False,
                "low", "Insufficient location or category context to perform reconciliation."
            )

        # Track matches
        active_exact_matches = []
        active_broad_matches = []
        resolved_exact_matches = []
        
        for doc in history:
            h_cat = doc.get("category")
            h_status = doc.get("status", "open").lower()
            h_bid = doc.get("building_id")
            h_rid = doc.get("room_id")
            
            if h_cat != cat:
                continue
                
            is_active = h_status in ["open", "assigned", "in_progress", "escalated", "pending"]
            is_resolved = h_status in ["resolved", "verified", "closed", "completed"]
            
            is_exact_loc = (h_bid == b_id and h_rid == r_id and has_exact_location)
            is_broad_loc = (h_bid == b_id and has_broad_location and not is_exact_loc)
            
            if is_exact_loc:
                if is_active:
                    active_exact_matches.append(doc)
                elif is_resolved:
                    resolved_exact_matches.append(doc)
            elif is_broad_loc:
                if is_active:
                    active_broad_matches.append(doc)

        # Rule evaluation
        
        # E - RECURRING_ISSUE
        if len(resolved_exact_matches) >= 2:
            return self._build_result(
                "RECURRING_ISSUE", 
                [m.get("id") for m in resolved_exact_matches],
                True, True, False, True,
                "high", "Multiple historical resolved complaints at this exact location indicate a recurring issue."
            )
            
        # D - REOPENED_ISSUE
        if len(resolved_exact_matches) == 1:
            return self._build_result(
                "REOPENED_ISSUE",
                [resolved_exact_matches[0].get("id")],
                True, True, False, True,
                "high", "A previous complaint at this exact location was resolved, but the issue appears to have reopened."
            )
            
        # C - EXISTING_ISSUE
        # Exact location match + active status + same category.
        if active_exact_matches:
            return self._build_result(
                "EXISTING_ISSUE",
                [m.get("id") for m in active_exact_matches],
                True, True, True, False,
                "high", "An exact match for this issue is already active at this location."
            )
            
        # B - POSSIBLE_DUPLICATE
        # Broad location match (e.g. building only) + active + same category.
        # Differs from EXISTING_ISSUE because the room is different or missing, so we can't definitively merge it.
        if active_broad_matches:
            return self._build_result(
                "POSSIBLE_DUPLICATE",
                [m.get("id") for m in active_broad_matches],
                False, True, True, False,
                "medium", "A similar issue is active in the same building, but the exact room lacks sufficient specificity to confirm it is the exact same issue."
            )
            
        # A - NEW_ISSUE
        return self._build_result(
            "NEW_ISSUE", [], False, False, False, False,
            "high", "No sufficiently similar active or historical complaint found. Proceeding as a new issue."
        )

    def _build_result(self, state, matched_ids, loc_match, cat_match, active_match, hist_match, conf_level, reason):
        return {
            "state": state,
            "matched_complaints": matched_ids,
            "context": {
                "location_match": loc_match,
                "category_match": cat_match,
                "active_match": active_match,
                "historical_match": hist_match
            },
            "confidence": {
                "level": conf_level,
                "reason": reason
            },
            "explanation": f"State reconciled to {state} based on historical context."
        }
