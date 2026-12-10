# SynapseOS Aspect Classifier (Model 2)

This directory contains the machine learning pipelines and artifacts for the **Multi-Label Complaint Aspect Classifier**, responsible for tagging incoming student complaints with relevant infrastructure categories (e.g., `WiFi`, `Electrical/AC`, `Lab Equipment`).

## Directory Structure

```
02_aspect_classifier/
│
├── baseline_tfidf/             # Artifacts for the classical TF-IDF model
├── distilbert_experiment/      # Legacy/Exploratory DistilBERT fine-tuning scripts
├── setfit_model/               # Production-ready SetFit sentence-transformer artifacts
├── reports/                    # Dataset audits and model comparison metrics
│
├── src/
│   ├── analyze_and_split.py    # Dataset auditing and stratified splitting logic
│   ├── train_baseline.py       # Training script for TF-IDF + Logistic Regression
│   └── train_setfit.py         # Training script for SetFit + BGE-Small
│
└── README_Model2.md            # This documentation
```

## Model Evolution

We conducted a rigorous academic evaluation to find the best model for our highly imbalanced, small dataset (273 samples, 21 labels).

1. **DistilBERT (Exploratory):** Initial tests using standard full-transformer fine-tuning failed to generalize, yielding low macro-F1 scores due to the extreme lack of data support for rare classes.
2. **TF-IDF Baseline:** A classical pipeline achieved near-perfect benchmark metrics (Micro F1 0.95), but qualitative testing revealed it had merely memorized repetitive vocabulary templates in the dataset. It failed on real-world semantic paraphrasing.
3. **SetFit (Production Local):** Leveraging `BAAI/bge-small-en-v1.5`, the few-shot SetFit framework generated contrastive pairs to amplify the small dataset. It successfully understood semantics and out-of-distribution phrasing, yielding a solid Micro F1 of 0.79.

## The Hybrid Architecture

Because our dataset contains 21 labels but only 273 samples, no local model can reliably predict rare classes with high confidence. 

To solve this in production, SynapseOS implements a **Confidence-Aware Hybrid Architecture**:

```text
Student Complaint
       ↓
    SetFit (Local CPU Inference)
       ↓
  Calculate Confidence
       ↓
    [ >= 0.40? ]
   /            \
 YES             NO
  ↓              ↓
Return        Forward to
SetFit      Gemini Multimodal 
Labels       LLM Fallback
```

This ensures we get **lightning-fast, zero-cost local inference** for the majority of standard complaints, while reserving the **power of the foundation LLM** strictly for complex, ambiguous, or rare cases.
