# Model Comparison Report

This document compares the three multi-label classification architectures evaluated for the SynapseOS Campus Infrastructure Intelligence Platform.

## Evaluation Metrics

| Model | Micro F1 | Macro F1 | Weighted F1 | Exact Match | Training Time | Inference Time | Model Size |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DistilBERT** | ~0.41 | ~0.06 | N/A | N/A | ~15 min | ~50 ms | ~260 MB |
| **TF-IDF + OVR** | 0.9504 | 0.8634 | 0.9447 | 81.8% | 0.2 sec | 0.04 ms | 0.3 MB |
| **SetFit (bge-small)** | 0.7907 | 0.4677 | 0.7363 | 50.0% | 24 min | 14.2 ms | 128 MB |

## Generalization Analysis (Real-World Examples)

Despite the extremely high benchmark scores of the **TF-IDF baseline**, qualitative testing on unseen, realistically phrased complaints revealed a critical flaw:
* **TF-IDF** effectively memorized the repetitive templates in the dataset. It failed to identify classes when synonyms or different phrasing were used (e.g., missed "Projector" when context words changed).
* **SetFit** generalized significantly better to out-of-distribution phrasing, successfully capturing semantics (e.g., matching "Linux PCs" to `Lab Equipment`). However, SetFit's predictions were heavily biased toward the majority classes (`Classroom` and `Electrical/AC`) when the confidence was low.

## Final Recommendation
**SetFit** provides the best balance of semantic understanding and performance. To mitigate its bias on the imbalanced dataset, a **Hybrid Architecture** is recommended: use SetFit for fast, local first-pass classification, and fall back to the Gemini multimodal LLM when SetFit's confidence score is below an optimal threshold (e.g., `< 0.40`).
