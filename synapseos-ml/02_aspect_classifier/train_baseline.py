import pandas as pd
import numpy as np
import json
import time
import os
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier
from sklearn.preprocessing import MultiLabelBinarizer
from sklearn.metrics import classification_report, precision_recall_fscore_support, hamming_loss, accuracy_score

# Directories
DATA_DIR = "../data"
OUT_DIR = "../baseline_tfidf"
os.makedirs(OUT_DIR, exist_ok=True)

# 1. Load Data
df_train = pd.read_csv(f"{DATA_DIR}/stratified_train.csv")
df_test = pd.read_csv(f"{DATA_DIR}/stratified_test.csv")

def parse_aspects(aspect_str):
    if pd.isna(aspect_str): return []
    return [a.strip() for a in str(aspect_str).split("|") if a.strip()]

df_train["aspect_list"] = df_train["Aspects"].apply(parse_aspects)
df_test["aspect_list"] = df_test["Aspects"].apply(parse_aspects)

mlb = MultiLabelBinarizer()
y_train = mlb.fit_transform(df_train["aspect_list"])
y_test = mlb.transform(df_test["aspect_list"])

# Save label mapping
label_mapping = {int(i): label for i, label in enumerate(mlb.classes_)}
with open(f"{OUT_DIR}/label_mapping.json", "w") as f:
    json.dump(label_mapping, f, indent=4)

# 2. Build Pipeline
vectorizer = TfidfVectorizer(ngram_range=(1,2), sublinear_tf=True, min_df=2, max_features=5000)
X_train_vec = vectorizer.fit_transform(df_train["Complaint_Description"])
X_test_vec = vectorizer.transform(df_test["Complaint_Description"])

classifier = OneVsRestClassifier(LogisticRegression(class_weight="balanced", random_state=42, max_iter=1000))

# 3. Train
start_train = time.time()
classifier.fit(X_train_vec, y_train)
train_time = time.time() - start_train

# 4. Evaluate
start_infer = time.time()
y_pred = classifier.predict(X_test_vec)
infer_time_total = time.time() - start_infer
infer_time_per_sample = (infer_time_total / len(y_test)) * 1000 # in ms

# Calculate Metrics
micro_p, micro_r, micro_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="micro", zero_division=0)
macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="macro", zero_division=0)
weighted_p, weighted_r, weighted_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="weighted", zero_division=0)
h_loss = hamming_loss(y_test, y_pred)
exact_match = accuracy_score(y_test, y_pred)

# Per-class metrics
class_report_dict = classification_report(y_test, y_pred, target_names=mlb.classes_, output_dict=True, zero_division=0)
df_report = pd.DataFrame(class_report_dict).transpose()
df_report.to_csv(f"{OUT_DIR}/classification_report.csv", index=True)

# 5. Save Models
joblib.dump(classifier, f"{OUT_DIR}/model.pkl")
joblib.dump(vectorizer, f"{OUT_DIR}/vectorizer.pkl")

model_size = os.path.getsize(f"{OUT_DIR}/model.pkl") / 1024 # KB
vec_size = os.path.getsize(f"{OUT_DIR}/vectorizer.pkl") / 1024 # KB

metrics = {
    "Micro_Precision": round(micro_p, 4),
    "Micro_Recall": round(micro_r, 4),
    "Micro_F1": round(micro_f1, 4),
    "Macro_Precision": round(macro_p, 4),
    "Macro_Recall": round(macro_r, 4),
    "Macro_F1": round(macro_f1, 4),
    "Weighted_F1": round(weighted_f1, 4),
    "Hamming_Loss": round(h_loss, 4),
    "Exact_Match_Accuracy": round(exact_match, 4),
    "Training_Time_sec": round(train_time, 4),
    "Inference_Time_per_sample_ms": round(infer_time_per_sample, 4),
    "Model_Size_KB": round(model_size, 2),
    "Vectorizer_Size_KB": round(vec_size, 2)
}

with open(f"{OUT_DIR}/metrics.json", "w") as f:
    json.dump(metrics, f, indent=4)

print("BASELINE EVALUATION COMPLETED")
for k, v in metrics.items():
    print(f"{k}: {v}")

# 6. Test 10 Examples
examples = [
    "The projector in Lab 304 is not turning on.",
    "Linux is not installed on several PCs in the operating systems lab.",
    "The third-floor washroom has a leaking tap.",
    "The classroom fan is running but it is not cooling properly.",
    "WiFi and projector are both not working in Room 201.",
    "There is exposed electrical wiring near the staircase.",
    "The ceiling has a visible crack and water is leaking from it.",
    "AC is working but making a very loud noise.",
    "One computer is not booting and the LAN connection is also unavailable.",
    "There is garbage near the washroom and one tap is broken."
]

print("\n--- 10 REALISTIC SYNAPSEOS EXAMPLES ---")
X_ex_vec = vectorizer.transform(examples)
ex_preds = classifier.predict(X_ex_vec)
ex_probs = classifier.predict_proba(X_ex_vec)

for i, text in enumerate(examples):
    print(f"\nINPUT: {text}")
    pred_labels = [mlb.classes_[j] for j, val in enumerate(ex_preds[i]) if val == 1]
    
    scores = [(mlb.classes_[j], ex_probs[i][j]) for j, val in enumerate(ex_preds[i]) if val == 1]
    scores.sort(key=lambda x: x[1], reverse=True)
    
    print(f"PREDICTED ASPECTS: {pred_labels}")
    print(f"CONFIDENCE SCORES: {[(l, round(p, 3)) for l, p in scores]}")
