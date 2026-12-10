# Experiment Summary: Aspect Classification (Model 2)

## 1. Dataset Breakdown
* **Source:** HuggingFace (`alaminxpro/university-students-complaints`)
* **Size:** 332 total complaints.
* **Aspect Labels:** 21 distinct categories.
* **Imbalance:** Severe. The top two classes (`Electrical/AC` and `Classroom`) account for over 50% of all positive instances, while classes like `Registration` and `Canteen` have fewer than 5 samples total.
* **Multi-label Characteristic:** ~57% of all complaints contain more than one aspect label.

## 2. Methodology
To find the optimal classifier for this constrained dataset, we systematically built and evaluated three distinct architectures:
1. **Exploratory DistilBERT:** Standard fine-tuning of a transformer language model.
2. **TF-IDF Baseline:** A classical NLP pipeline using N-Grams and One-Vs-Rest Logistic Regression.
3. **SetFit (Sentence Transformer Few-Shot):** A few-shot learning framework leveraging `BAAI/bge-small-en-v1.5` to generate contrastive pairs, effectively amplifying the small dataset, paired with a Logistic Regression head.

A robust **Multilabel Stratified Split (80/20)** was utilized to ensure fair evaluation, carefully distributing the rare classes.

## 3. Training Configuration
* **TF-IDF:** `ngram_range=(1,2)`, `min_df=2`, `class_weight="balanced"`.
* **SetFit:** `BAAI/bge-small-en-v1.5` backbone, `num_iterations=20` (generating 8,480 contrastive pairs), CPU training for 1 epoch. Class-specific probability thresholds tuned on a 20% validation split to optimize F1 scores.

## 4. Evaluation Metrics
* **DistilBERT:** Underperformed (Micro F1 ~0.41), likely due to the dataset being too small to effectively update all weights without overfitting.
* **TF-IDF:** Over-performed on metrics (Micro F1 0.95), entirely due to data leakage via overlapping vocabulary templates in the synthetic/repetitive dataset.
* **SetFit:** Balanced performance (Micro F1 0.79). 

## 5. Observations
* **TF-IDF** is a "brittle" learner. It scored perfectly on benchmark data but collapsed on our 10 unseen real-world generalization tests.
* **SetFit** proved to be a "semantic" learner. It successfully mapped unseen phrasing (e.g., "Linux PCs") to the correct class (`Lab Equipment`).

## 6. Limitations
No architecture can solve extreme class imbalance magically. Because there are only 273 training samples across 21 overlapping labels, SetFit's classification head became heavily biased towards guessing `Classroom` on ambiguous texts. 

## 7. Final Recommendation
Do not rely on a single local ML model to handle 100% of the complex, noisy student complaints. 

**Production Implementation:** Implement a **Hybrid Confidence Architecture**. 
Pass the complaint through SetFit. If the max confidence score exceeds the tuned threshold, accept the fast local prediction. If it falls below the threshold, automatically route the text to the **Gemini Multimodal LLM** for deeper reasoning. This provides the ultimate balance of local speed, API cost savings, and high-accuracy robustness.
