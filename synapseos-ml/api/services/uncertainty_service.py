from typing import Dict, Any, List

class UncertaintyService:
    def assess(self, data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Determines evidence sufficiency systematically.
        """
        gemini = data.get("gemini", {})
        yolo = data.get("yolo", {})
        fusion = data.get("fusion", {})
        recon = data.get("reconciliation", {})
        text_desc = data.get("description", "")
        location = data.get("location", "")
        
        has_gemini = bool(gemini and gemini.get("ai_detected_object") or gemini.get("detectedObject"))
        has_yolo = bool(yolo and yolo.get("detections") is not None)
        has_text = bool(text_desc and str(text_desc).strip())
        has_location = bool(location and str(location).strip())
        has_history = bool(recon and recon.get("context", {}).get("historical_match"))

        # 1. Missing Evidence Identification
        missing_evidence = []
        if not has_text:
            missing_evidence.append("text_description")
        if not has_yolo:
            missing_evidence.append("visual_evidence")
        if not has_location:
            missing_evidence.append("location")
        if not has_history:
            missing_evidence.append("historical_context")
        if not has_gemini:
            missing_evidence.append("gemini_analysis")

        # 2. Conflicting Evidence Identification
        conflicting_evidence = []
        fusion_conflicts = fusion.get("conflicts", [])
        if fusion_conflicts:
            # We map string conflicts back to source names deterministically
            conflicting_evidence.extend(["gemini", "yolo"])
            
        # 3. Status Determination
        reasons = []
        status = "INSUFFICIENT"
        
        # Base criteria for insufficiency
        if not has_text and not has_yolo:
            reasons.append("Both text description and visual evidence are missing. Core basis for complaint is unknown.")
            status = "INSUFFICIENT"
        elif not has_location:
            reasons.append("Location is completely missing. Cannot route or verify accurately.")
            status = "INSUFFICIENT"
        elif conflicting_evidence:
            reasons.append("Evidence sources explicitly disagree. Human review is recommended.")
            status = "CONFLICTING"
        elif missing_evidence and (has_text or has_yolo) and has_location:
            reasons.append(f"Essential parameters are present, but {len(missing_evidence)} secondary context items are missing.")
            status = "PARTIALLY_SUFFICIENT"
        else:
            reasons.append("All primary evidence domains (text, visual, location, history) align positively.")
            status = "SUFFICIENT"

        # 4. Recommendation Logic
        recommended_action = "PROCEED"
        
        if status == "INSUFFICIENT":
            if not has_location:
                recommended_action = "REQUEST_LOCATION"
            elif not has_text and not has_yolo:
                recommended_action = "REQUEST_PHOTO"
        elif status == "CONFLICTING":
            recommended_action = "REQUEST_STAFF_REVIEW"
        elif status == "PARTIALLY_SUFFICIENT":
            if "visual_evidence" in missing_evidence:
                recommended_action = "REQUEST_PHOTO"
            elif "text_description" in missing_evidence:
                recommended_action = "REQUEST_DESCRIPTION"
            else:
                recommended_action = "PROCEED"
        elif status == "SUFFICIENT":
            recommended_action = "NO_ADDITIONAL_EVIDENCE_REQUIRED"

        return {
            "status": status,
            "missing_evidence": missing_evidence,
            "conflicting_evidence": list(set(conflicting_evidence)),
            "reasons": reasons,
            "recommended_action": recommended_action
        }
