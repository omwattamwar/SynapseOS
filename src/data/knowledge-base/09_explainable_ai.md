# Explainable AI

## What is XAI in SynapseOS?
Explainable AI (XAI) ensures that all AI decisions are transparent. Instead of just assigning a severity score of High, the system tells the user why (e.g., "The visual evidence shows a major water leak which is a safety hazard").

## Providing Reasoning
Every prediction generates a Reasoning Text. We use Gemini 3.6 Flash to combine image and text analysis into human-readable explanations.

## SHAP Explanations
For the ML models, we employ SHAP (SHapley Additive exPlanations) in the backend to understand which features (workload, severity, material) most heavily influenced the SLA deadline prediction.