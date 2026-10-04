# AI Architecture

## Multi-Model Pipeline
SynapseOS uses a hybrid AI pipeline. We utilize Gemini Vision to analyze user-uploaded photos for damage detection. Gemini NLP processes text descriptions. The results are fused into a reasoned summary for the user.

## SLA Prediction Model
After initial classification, the data passes to a Python Flask microservice running an XGBoost regression model. This predicts the exact number of days required for resolution based on historical features.

## Retrieval-Augmented Generation (RAG)
The Project Assistant chatbot utilizes a RAG architecture. It chunks our knowledge base, embeds text using text-embedding-004, and retrieves context via cosine similarity to answer user questions securely.