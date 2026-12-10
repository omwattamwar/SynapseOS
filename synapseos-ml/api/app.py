from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import pandas as pd
import traceback
import os
import sys
from pathlib import Path

# Ensure api directory is on sys.path so services can be imported from any working directory
_API_DIR = Path(__file__).resolve().parent
if str(_API_DIR) not in sys.path:
    sys.path.insert(0, str(_API_DIR))

from services.aspect_service import AspectService
from services.vision_service import VisionService
from services.evidence_fusion_service import EvidenceFusionService
from services.state_reconciliation_service import StateReconciliationService
from services.explainability_service import ExplainabilityService
from services.uncertainty_service import UncertaintyService
from services.maintenance_decision_service import MaintenanceDecisionService

app = Flask(__name__)
CORS(app)

from pathlib import Path

# Resolve base synapseos-ml project root relative to this file's location
PROJECT_ROOT = Path(__file__).resolve().parent.parent

# --- Load SLA model ---
try:
    SLA_MODEL_PATH = PROJECT_ROOT / "01_sla_predictor" / "artifacts" / "sla_model.pkl"
    FEATURE_NAMES_PATH = PROJECT_ROOT / "01_sla_predictor" / "artifacts" / "feature_names.pkl"
    model_sla = joblib.load(SLA_MODEL_PATH)
    expected_features = joblib.load(FEATURE_NAMES_PATH)
    print("[SUCCESS] SLA model loaded")
except Exception as e:
    print(f"[ERROR] SLA model failed: {e}")
    model_sla = None

# --- Load Aspect classifier ---
# Use the modular AspectService with resolved local filesystem paths
aspect_service = AspectService(
    model_dir=str((PROJECT_ROOT / "02_aspect_classifier" / "setfit_model" / "model").resolve()),
    label_mapping_path=str((PROJECT_ROOT / "02_aspect_classifier" / "setfit_model" / "label_mapping.json").resolve()),
    thresholds_path=str((PROJECT_ROOT / "02_aspect_classifier" / "setfit_model" / "thresholds.json").resolve()),
    fallback_threshold=0.40
)
aspect_service.load_model()

# --- Load Vision Service ---
try:
    vision_service = VisionService()
    print("[SUCCESS] VisionService initialized (lazy loaded)")
except Exception as e:
    print(f"[ERROR] VisionService init failed: {e}")
    vision_service = None

from datetime import datetime, timezone, timedelta

# --- SLA helper function ---
def transform_sla_input(data: dict, expected_features: list) -> pd.DataFrame:
    """
    Transforms incoming raw request JSON into the exact one-hot feature vector
    expected by the frozen XGBoost SLA model (artifacts/sla_model.pkl).
    """
    feat_dict = {f: 0.0 for f in expected_features}

    # 1. Numeric features with valid defaults matching training distributions
    feat_dict['damage_score'] = float(data.get('damage_score', 50.0))
    feat_dict['emergency_score'] = float(data.get('emergency_score', 50.0))
    feat_dict['duplicate_count'] = float(data.get('duplicate_count', 0.0))
    feat_dict['room_health_score'] = float(data.get('room_health_score', 75.0))
    feat_dict['is_weekend'] = float(data.get('is_weekend', 0.0))
    feat_dict['technician_workload'] = float(data.get('technician_workload', 3.0))

    # 2. Category mapping (supports 'category' and 'issue_category')
    cat = data.get('category') or data.get('issue_category')
    if cat:
        cat_str = str(cat).strip()
        direct_key = f"category_{cat_str}"
        if direct_key in feat_dict:
            feat_dict[direct_key] = 1.0
        elif cat_str.lower() == 'electrical' and 'category_Electrical Fault' in feat_dict:
            feat_dict['category_Electrical Fault'] = 1.0
        elif cat_str.lower() in ['ac', 'fan', 'hvac'] and 'category_Fan/AC Issue' in feat_dict:
            feat_dict['category_Fan/AC Issue'] = 1.0
        elif cat_str.lower() in ['wifi', 'wi-fi', 'internet'] and 'category_Wi-Fi Problem' in feat_dict:
            feat_dict['category_Wi-Fi Problem'] = 1.0
        elif cat_str.lower() in ['lab pc', 'computer', 'pc'] and 'category_Lab PC Issue' in feat_dict:
            feat_dict['category_Lab PC Issue'] = 1.0

    # 3. Severity mapping (CRITICAL, HIGH, MEDIUM, LOW)
    sev = data.get('severity')
    if sev:
        sev_str = str(sev).strip().upper()
        sev_key = f"severity_{sev_str}"
        if sev_key in feat_dict:
            feat_dict[sev_key] = 1.0

    # 4. Building type (Academic, Administrative, Amenities, Laboratory)
    bld = data.get('building_type')
    if bld:
        bld_str = str(bld).strip()
        bld_key = f"building_type_{bld_str}"
        if bld_key in feat_dict:
            feat_dict[bld_key] = 1.0

    # 5. Time of year / Season (Monsoon, Spring, Summer, Winter)
    toy = data.get('time_of_year') or data.get('season')
    if toy:
        toy_str = str(toy).strip().capitalize()
        toy_key = f"time_of_year_{toy_str}"
        if toy_key in feat_dict:
            feat_dict[toy_key] = 1.0

    # 6. Department (Civil, Electrical, General, HVAC, IT Support, Plumbing)
    dept = data.get('department')
    if not dept and cat:
        dept_map = {
            'Pipe Leakage': 'Plumbing', 'Ceiling Leak': 'Plumbing',
            'Electrical Fault': 'Electrical', 'Light Not Working': 'Electrical',
            'Fan/AC Issue': 'HVAC', 'Wall Damage': 'Civil', 'Furniture Damage': 'Civil',
            'Lab PC Issue': 'IT Support', 'Wi-Fi Problem': 'IT Support', 'Other': 'General'
        }
        dept = dept_map.get(cat)
    if dept:
        dept_str = str(dept).strip()
        dept_key = f"department_{dept_str}"
        if dept_key in feat_dict:
            feat_dict[dept_key] = 1.0

    # 7. Material (concrete, glass, metal, plastic, unknown, upholstered, wooden)
    mat = data.get('material')
    if mat:
        mat_str = str(mat).strip().lower()
        mat_key = f"material_{mat_str}"
        if mat_key in feat_dict:
            feat_dict[mat_key] = 1.0

    return pd.DataFrame([feat_dict])[expected_features]


# --- SLA endpoint ---
@app.route("/predict-sla", methods=["POST"])
def predict_sla():
    if not model_sla:
        return jsonify({"error": "SLA model not loaded"}), 500
    try:
        data = request.get_json(silent=True)
        if data is None or not isinstance(data, dict):
            return jsonify({"error": "Invalid or missing JSON payload"}), 400

        df_input = transform_sla_input(data, expected_features)
        pred = float(model_sla.predict(df_input)[0])
        pred_days = round(max(0.5, pred), 1)
        sla_hours = round(pred_days * 24.0, 1)
        sla_deadline = (datetime.now(timezone.utc) + timedelta(days=pred_days)).isoformat()

        return jsonify({
            "predicted_days": pred_days,
            "sla_days": pred_days,
            "sla_hours": sla_hours,
            "sla_deadline": sla_deadline
        })
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 400

# --- Aspect classification endpoint ---
@app.route("/classify-aspects", methods=["POST"])
def classify_aspects():
    if not aspect_service.is_ready:
        return jsonify({"error": "Aspect model not loaded"}), 500
    try:
        data = request.get_json(silent=True)
        if not data or "text" not in data:
            return jsonify({"error": "No text provided"}), 400
            
        text = data.get("text", "").strip()
        if not text:
            return jsonify({"error": "Empty text provided"}), 400
            
        # Call the modular service
        result = aspect_service.predict(text)
        
        return jsonify(result)
        
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 400


# --- Load Evidence Fusion Service ---
try:
    fusion_service = EvidenceFusionService()
    print("[SUCCESS] EvidenceFusionService initialized")
except Exception as e:
    print(f"[ERROR] EvidenceFusionService init failed: {e}")
    fusion_service = None

# --- Load State Reconciliation Service ---
try:
    reconciliation_service = StateReconciliationService()
    print("[SUCCESS] StateReconciliationService initialized")
except Exception as e:
    print(f"[ERROR] StateReconciliationService init failed: {e}")
    reconciliation_service = None

# --- Load Explainability Service ---
try:
    explainability_service = ExplainabilityService()
    print("[SUCCESS] ExplainabilityService initialized")
except Exception as e:
    print(f"[ERROR] ExplainabilityService init failed: {e}")
    explainability_service = None

# --- Load Uncertainty Service ---
try:
    uncertainty_service = UncertaintyService()
    print("[SUCCESS] UncertaintyService initialized")
except Exception as e:
    print(f"[ERROR] UncertaintyService init failed: {e}")
    uncertainty_service = None

# --- Vision Endpoint ---
@app.route("/analyze-image", methods=["POST"])
def analyze_image():
    # Helper to return matching schema
    def _error(code, msg, status=400):
        return jsonify({
            "success": False,
            "model": "yolo26n",
            "model_type": "object_detection",
            "detections": [],
            "image": None,
            "error": {
                "code": code,
                "message": msg
            }
        }), status

    if vision_service is None:
        return _error("SERVICE_UNAVAILABLE", "Vision service is not available.", 500)

    if 'image' not in request.files:
        return _error("MISSING_IMAGE", "No image field provided in the request.", 400)

    file = request.files['image']
    if not file or not file.filename:
        return _error("EMPTY_FILENAME", "Empty image file provided.", 400)

    MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB limit for this endpoint

    try:
        image_bytes = file.read()
    except Exception:
        return _error("INTERNAL_ERROR", "Failed to read uploaded image data.", 500)

    if len(image_bytes) == 0:
        return _error("EMPTY_IMAGE", "Uploaded image is empty.", 400)

    if len(image_bytes) > MAX_IMAGE_BYTES:
        return _error("PAYLOAD_TOO_LARGE", "Image exceeds maximum allowed size.", 413)

    try:
        # YOLO26n is currently COCO-pretrained.
        # It is NOT yet a SynapseOS infrastructure-defect model.
        result = vision_service.detect(image_bytes)
    except Exception:
        return _error("INTERNAL_ERROR", "Unexpected internal failure during inference.", 500)

    if not result.get("success"):
        err_msg = result.get("error", "")
        err_lower = err_msg.lower()
        
        # Determine error type strictly without leaking internal exceptions
        if "cannot identify image" in err_lower or "invalid image" in err_lower or "unsupported" in err_lower:
            return _error("UNSUPPORTED_MEDIA_TYPE", "Uploaded file is not a supported image format.", 415)
        else:
            return _error("INFERENCE_FAILED", "Image inference failed.", 500)

    # Success - Explicit API Contract Construction
    detections = result.get("detections", [])
    detected_obj = detections[0]["class"] if detections else None
    summary_msg = (
        f"YOLO26n detected {len(detections)} object(s): {', '.join([d['class'] for d in detections])}"
        if detections
        else "No COCO objects detected by YOLO26n baseline"
    )

    return jsonify({
        "success": True,
        "model": "yolo26n",
        "model_type": "object_detection",
        "detections": detections,
        "detected_object": detected_obj,
        "summary": summary_msg,
        "image": {
            "width": result.get("image", {}).get("width", 0),
            "height": result.get("image", {}).get("height", 0)
        },
        "error": None
    }), 200

# --- Evidence Fusion Endpoint ---
@app.route("/fuse-evidence", methods=["POST"])
def fuse_evidence():
    if fusion_service is None:
        return jsonify({"status": "insufficient_evidence", "error": "Fusion service unavailable"}), 500
    try:
        data = request.get_json(silent=True) or {}
        result = fusion_service.fuse(data)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"status": "insufficient_evidence", "error": str(e)}), 500

# --- State Reconciliation Endpoint ---
@app.route("/reconcile-state", methods=["POST"])
def reconcile_state():
    if reconciliation_service is None:
        return jsonify({"state": "INSUFFICIENT_CONTEXT", "error": "Reconciliation service unavailable"}), 500
    try:
        data = request.get_json(silent=True) or {}
        new_context = data.get("new_context", {})
        history = data.get("history", [])
        result = reconciliation_service.reconcile(new_context, history)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"state": "INSUFFICIENT_CONTEXT", "error": str(e)}), 500

# --- Explainability Endpoint ---
@app.route("/explain-decision", methods=["POST"])
def explain_decision():
    if explainability_service is None:
        return jsonify({"summary": "Explainability service unavailable", "error": True}), 500
    try:
        data = request.get_json(silent=True) or {}
        result = explainability_service.explain(data)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"summary": f"Explainability generation failed: {str(e)}", "error": True}), 500

# --- Uncertainty Assessment Endpoint ---
@app.route("/assess-uncertainty", methods=["POST"])
def assess_uncertainty():
    if uncertainty_service is None:
        return jsonify({"status": "INSUFFICIENT", "error": True}), 500
    try:
        data = request.get_json(silent=True) or {}
        result = uncertainty_service.assess(data)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"status": "INSUFFICIENT", "error": str(e)}), 500

# --- Load Maintenance Decision Service ---
try:
    maintenance_decision_service = MaintenanceDecisionService()
    print("[SUCCESS] MaintenanceDecisionService initialized")
except Exception as e:
    print(f"[ERROR] MaintenanceDecisionService init failed: {e}")
    maintenance_decision_service = None

# --- Maintenance Decision Support Endpoint ---
@app.route("/support-maintenance-decision", methods=["POST"])
def support_maintenance_decision():
    if maintenance_decision_service is None:
        return jsonify({"error": "MaintenanceDecisionService not available"}), 500
    try:
        data = request.get_json(silent=True) or {}
        result = maintenance_decision_service.evaluate(data, data.get('current_time'))
        return jsonify(result), 200
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "sla_model": model_sla is not None,
        "aspect_model": aspect_service.is_ready
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001)






