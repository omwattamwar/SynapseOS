from typing import Dict, Any

class ExplainabilityService:
    def explain(self, data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Creates a deterministic provenance and explanation trace.
        """
        gemini = data.get("gemini", {})
        yolo = data.get("yolo", {})
        fusion = data.get("fusion", {})
        recon = data.get("reconciliation", {})
        
        has_gemini = bool(gemini)
        has_yolo = bool(yolo)
        has_yolo_detections = bool(yolo.get("detections"))
        has_fusion = bool(fusion)
        has_recon = bool(recon)
        
        # 1. Provenance
        sources = []
        if has_gemini:
            sources.append({"source": "gemini", "available": True, "model": "gemini-1.5-flash-latest"})
        else:
            sources.append({"source": "gemini", "available": False})
            
        if has_yolo:
            sources.append({"source": "yolo", "available": True, "model": yolo.get("model", "yolo26n")})
        else:
            sources.append({"source": "yolo", "available": False})
            
        if has_fusion:
            sources.append({"source": "evidence_fusion", "available": True})
        
        if has_recon:
            sources.append({"source": "state_reconciliation", "available": True})
            
        provenance = {
            "sources": sources,
            "matched_historical_complaints": recon.get("matched_complaints", []) if has_recon else []
        }
        
        # 2. Decision Trace
        decision = recon.get("state", "UNKNOWN")
        rules_applied = []
        recon_context = recon.get("context", {})
        if recon_context.get("location_match"):
            rules_applied.append("same_location")
        if recon_context.get("category_match"):
            rules_applied.append("same_category")
        if recon_context.get("active_match"):
            rules_applied.append("active_status")
        if recon_context.get("historical_match"):
            rules_applied.append("resolved_status")
            
        decision_trace = {
            "decision": decision,
            "rules_applied": rules_applied,
            "supporting_complaints": recon.get("matched_complaints", []) if has_recon else []
        }
        
        # 3. Human Explanation
        explanations = []
        
        # State Explanation
        if decision == "NEW_ISSUE":
            explanations.append("Classified as NEW_ISSUE because no sufficiently similar historical complaint was found.")
        elif decision == "POSSIBLE_DUPLICATE":
            explanations.append("Classified as POSSIBLE_DUPLICATE because an active complaint exists in the same building with the same category, though exact room match could not be confirmed.")
        elif decision == "EXISTING_ISSUE":
            explanations.append("Classified as EXISTING_ISSUE because an active complaint matches the exact location and category.")
        elif decision == "REOPENED_ISSUE":
            explanations.append("Classified as REOPENED_ISSUE because the complaint matches the exact location and category of a previously resolved complaint.")
        elif decision == "RECURRING_ISSUE":
            explanations.append("Classified as RECURRING_ISSUE because multiple historical complaints have been resolved at this exact location for the same category.")
        else:
            explanations.append("State classification was inconclusive or insufficient context was provided.")
            
        # Fusion Explanation
        fusion_agreement = fusion.get("agreement", {}).get("overall", "unknown")
        if fusion_agreement == "strong":
            explanations.append("Evidence is strongly consistent because both Gemini and YOLO independently detected the objects.")
        elif fusion_agreement == "partial" and has_gemini and not has_yolo_detections:
            explanations.append("Evidence is partially consistent because Gemini provided an object assessment while visual YOLO evidence was unavailable or empty.")
        elif fusion_agreement == "partial" and has_yolo_detections and not has_gemini:
            explanations.append("Evidence is partially consistent because YOLO detected objects but Gemini did not provide an assessment.")
        elif fusion_agreement == "conflicting":
            explanations.append("Evidence is conflicting; the visual evidence provided by YOLO contradicts the text assessment from Gemini.")
            
        summary = " ".join(explanations)
        
        # 4. Confidence
        fusion_conf = fusion.get("confidence", {})
        recon_conf = recon.get("confidence", {})
        
        level = recon_conf.get("level", fusion_conf.get("level", "unknown"))
        score = fusion_conf.get("score")
        
        confidence = {
            "level": level
        }
        if score is not None:
            confidence["score"] = score
            
        return {
            "summary": summary,
            "provenance": provenance,
            "decision_trace": decision_trace,
            "confidence": confidence
        }

