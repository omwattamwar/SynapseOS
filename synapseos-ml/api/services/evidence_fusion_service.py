class EvidenceFusionService:
    def fuse(self, data: dict) -> dict:
        text = data.get("text", "")
        gemini = data.get("gemini") or {}
        yolo = data.get("yolo") or {}
        location = data.get("location", "")
        history = data.get("history") or {}

        has_text = bool(text and str(text).strip())
        
        # Gemini evidence
        gemini_detected = gemini.get("detectedObject") or gemini.get("ai_detected_object")
        has_gemini = bool(gemini)
        
        # YOLO evidence
        detections = yolo.get("detections", [])
        has_yolo = bool(yolo and isinstance(detections, list))
        
        has_location = bool(location and str(location).strip())
        has_history = bool(history)

        sources = {
            "text": has_text,
            "gemini": has_gemini,
            "yolo": has_yolo,
            "location": has_location,
            "history": has_history
        }

        conflicts = []
        visual_text_agreement = None
        agreement_overall = "insufficient"
        score = 0.0

        if not has_gemini and not has_yolo:
            return {
                "status": "insufficient_evidence",
                "evidence_sources": sources,
                "agreement": {"visual_text_agreement": None, "overall": "insufficient"},
                "confidence": {"score": 0.0, "level": "low"},
                "conflicts": ["visual evidence is absent", "gemini evidence is absent"],
                "explanation": "No meaningful AI evidence available for fusion."
            }

        if has_gemini and has_yolo:
            if gemini_detected and not detections:
                conflicts.append("Gemini identifies an object but YOLO has no detections")
            if detections and not gemini_detected:
                conflicts.append("YOLO detects objects but Gemini identifies no object")
                
        if has_gemini:
            # check confidence
            g_conf = gemini.get("confidence", gemini.get("detection_confidence", 100))
            if isinstance(g_conf, (int, float)) and g_conf < 50:
                conflicts.append("Gemini confidence is low")
                
        if has_yolo and not detections:
            conflicts.append("visual evidence is absent or empty")

        # Determine agreement
        if has_gemini and has_yolo and detections and gemini_detected:
            agreement_overall = "partial" if conflicts else "strong"
            visual_text_agreement = "agrees" if not conflicts else "disagrees"
        elif has_gemini or has_yolo:
            agreement_overall = "partial"

        if conflicts:
            agreement_overall = "conflicting"

        # Calculate Confidence Score deterministically
        if agreement_overall == "strong":
            score = 0.9
        elif agreement_overall == "partial":
            score = 0.6
        elif agreement_overall == "conflicting":
            score = 0.4
        else:
            score = 0.1

        level = "high" if score > 0.7 else "medium" if score > 0.4 else "low"

        return {
            "evidence_sources": sources,
            "agreement": {
                "visual_text_agreement": visual_text_agreement,
                "overall": agreement_overall
            },
            "confidence": {
                "score": score,
                "level": level
            },
            "conflicts": conflicts,
            "explanation": f"Fusion complete. {len(conflicts)} conflicts found."
        }

