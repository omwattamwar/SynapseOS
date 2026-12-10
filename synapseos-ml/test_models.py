import sys, os, joblib, pandas as pd
sys.path.insert(0, 'api')

# 1. Test SetFit
print("\n--- Testing SetFit ---")
try:
    from services.aspect_service import AspectService
    aspect_service = AspectService(
        model_dir="02_aspect_classifier/setfit_model/model",
        label_mapping_path="02_aspect_classifier/setfit_model/label_mapping.json",
        thresholds_path="02_aspect_classifier/setfit_model/thresholds.json",
        fallback_threshold=0.40
    )
    aspect_service.load_model()
    res = aspect_service.predict("The AC is leaking in the library.")
    print("SetFit Test Result:", res)
except Exception as e:
    print("SetFit Test Failed:", e)

# 2. Test XGBoost
print("\n--- Testing XGBoost ---")
try:
    model_sla = joblib.load("01_sla_predictor/artifacts/sla_model.pkl")
    expected_features = joblib.load("01_sla_predictor/artifacts/feature_names.pkl")
    df = pd.DataFrame([{"issue_category": "Electrical"}])
    for col in expected_features:
        if col not in df.columns:
            df[col] = 0
    pred = model_sla.predict(df[expected_features])
    print("XGBoost Test Result:", pred)
except Exception as e:
    print("XGBoost Test Failed:", e)
