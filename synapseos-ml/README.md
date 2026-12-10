# SynapseOS Machine Learning Pipeline

Two independent ML models power the SynapseOS AI system.

## 📊 Model 1: SLA Predictor (XGBoost)
- **Task:** Regression — predict repair duration in days
- **Training data:** 50,000 synthetic records (cold-start ML)
- **Metrics:** R²=0.97, MAE=1.69 days, RMSE=3.01 days
- **Location:** `01_sla_predictor/`
- **Retrain:** `cd 01_sla_predictor/src && python train_synthetic_model.py`

## 📊 Model 2: Aspect Classifier (DistilBERT)
- **Task:** Multi-label classification — predict complaint aspects
- **Training data:** 332 real complaints from Hugging Face
- **Metrics:** See `02_aspect_classifier/artifacts/` after training
- **Location:** `02_aspect_classifier/`
- **Download data:** `cd 02_aspect_classifier/src && python download_dataset.py`
- **Retrain:** `python train_aspect_classifier.py`

## 🚀 API Server
- **Location:** `api/app.py`
- **Endpoints:**
  - `POST /predict-sla` — SLA prediction
  - `POST /classify-aspects` — Aspect classification
  - `GET /health` — Check both models
- **Run:** `cd api && python app.py`
- **Port:** 5001
