import os
import json
import numpy as np
from setfit import SetFitModel
import traceback
from pathlib import Path

# Resolve the root directory of synapseos-ml deterministically from this file's location
_ML_ROOT = Path(__file__).resolve().parent.parent.parent
_DEFAULT_MODEL_DIR = _ML_ROOT / "02_aspect_classifier" / "setfit_model" / "model"
_DEFAULT_LABEL_MAPPING = _ML_ROOT / "02_aspect_classifier" / "setfit_model" / "label_mapping.json"
_DEFAULT_THRESHOLDS = _ML_ROOT / "02_aspect_classifier" / "setfit_model" / "thresholds.json"

class AspectService:
    def __init__(self, model_dir=None, label_mapping_path=None, thresholds_path=None, fallback_threshold=0.40):
        self.model_dir = self._resolve_path(model_dir, _DEFAULT_MODEL_DIR)
        self.label_mapping_path = self._resolve_path(label_mapping_path, _DEFAULT_LABEL_MAPPING)
        self.thresholds_path = self._resolve_path(thresholds_path, _DEFAULT_THRESHOLDS)
        self.fallback_threshold = fallback_threshold
        
        self.model = None
        self.label_mapping = None
        self.thresholds = None
        self.is_ready = False

    @staticmethod
    def _resolve_path(provided_path, default_path: Path) -> Path:
        if provided_path is None:
            return default_path.resolve()
        p = Path(provided_path)
        # If absolute and exists, use it
        if p.is_absolute() and p.exists():
            return p.resolve()
        # If relative to current working directory and exists, use it
        if p.exists():
            return p.resolve()
        # Try resolving relative to _ML_ROOT
        candidate = (_ML_ROOT / str(provided_path).lstrip('./\\')).resolve()
        if candidate.exists():
            return candidate
        # Try stripping leading ../ or ..\
        clean_rel = str(provided_path).replace('../', '').replace('..\\', '')
        candidate_clean = (_ML_ROOT / clean_rel).resolve()
        if candidate_clean.exists():
            return candidate_clean
        # Default fallback
        return default_path.resolve()

    def load_model(self):
        try:
            print("[INFO] Loading SetFit Aspect Classifier...")
            model_path_str = str(self.model_dir.resolve())
            if not self.model_dir.exists():
                raise FileNotFoundError(f"SetFit model directory not found on filesystem: {model_path_str}")
            
            # Pass resolved local filesystem path string to SetFitModel.from_pretrained
            self.model = SetFitModel.from_pretrained(model_path_str)
            
            with open(self.label_mapping_path, "r", encoding="utf-8") as f:
                mapping = json.load(f)
                # Convert string keys back to int if necessary
                self.label_mapping = {int(k): v for k, v in mapping.items()}
                
            with open(self.thresholds_path, "r", encoding="utf-8") as f:
                self.thresholds = json.load(f)
                
            self.labels = [self.label_mapping[i] for i in range(len(self.label_mapping))]
            self.is_ready = True
            print("[SUCCESS] SetFit Aspect Classifier loaded successfully.")
        except Exception as e:
            print(f"[ERROR] Failed to load SetFit Aspect Classifier: {e}")
            traceback.print_exc()
            self.is_ready = False

    def predict(self, text):
        if not self.is_ready:
            raise RuntimeError("AspectService is not initialized.")
            
        # 1. Preprocessing / Prediction
        # SetFit predict_proba returns a numpy array or torch tensor of probabilities
        probs = self.model.predict_proba([text])[0]
        if hasattr(probs, "cpu"):
            probs = probs.cpu().numpy()
        else:
            probs = np.array(probs)
            
        # 2. Confidence Evaluation
        predicted_aspects = []
        max_conf = 0.0
        
        for i, label_name in enumerate(self.labels):
            prob = float(probs[i])
            if prob > max_conf:
                max_conf = prob
                
            class_threshold = self.thresholds.get(label_name, 0.5)
            if prob >= class_threshold:
                predicted_aspects.append({
                    "label": label_name,
                    "confidence": round(prob, 3)
                })
                
            # Sort by confidence descending
        predicted_aspects.sort(key=lambda x: x["confidence"], reverse=True)
        
        # 3. Fallback Logic
        if max_conf >= self.fallback_threshold and len(predicted_aspects) > 0:
            return {
                "aspects": predicted_aspects,
                "model": "setfit",
                "requires_review": False,
                "fallback_used": False
            }
        else:
            return {
                "aspects": [],
                "model": "setfit",
                "requires_review": True,
                "fallback_used": False,
                "fallback": "gemini_pending"
            }
