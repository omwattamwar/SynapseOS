import pandas as pd
import numpy as np
import json
import time
import os
import torch
from setfit import SetFitModel, Trainer, TrainingArguments
from datasets import Dataset
from sklearn.preprocessing import MultiLabelBinarizer
from sklearn.metrics import classification_report, precision_recall_fscore_support, hamming_loss, accuracy_score
from sklearn.model_selection import train_test_split

DATA_DIR = "../data"
OUT_DIR = "../setfit_model"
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
y_train_all = mlb.fit_transform(df_train["aspect_list"])
y_test = mlb.transform(df_test["aspect_list"])
labels = list(mlb.classes_)

# Save label mapping
label_mapping = {int(i): label for i, label in enumerate(labels)}
with open(f"{OUT_DIR}/label_mapping.json", "w") as f:
    json.dump(label_mapping, f, indent=4)

# Split 20% of train for threshold tuning to avoid test set leakage
df_t, df_val, y_t, y_val = train_test_split(df_train, y_train_all, test_size=0.2, random_state=42)

train_ds = Dataset.from_pandas(pd.DataFrame({'text': df_t["Complaint_Description"].tolist(), 'label': y_t.tolist()}))
val_ds = Dataset.from_pandas(pd.DataFrame({'text': df_val["Complaint_Description"].tolist(), 'label': y_val.tolist()}))
test_ds = Dataset.from_pandas(pd.DataFrame({'text': df_test["Complaint_Description"].tolist(), 'label': y_test.tolist()}))

# 2. Build SetFit Model
print("Loading BAAI/bge-small-en-v1.5...")
model = SetFitModel.from_pretrained(
    "BAAI/bge-small-en-v1.5",
    multi_target_strategy="one-vs-rest",
    use_differentiable_head=False # Uses Sklearn Logistic Regression by default
)

args = TrainingArguments(
    output_dir=OUT_DIR,
    num_iterations=20,
    seed=42,
)

trainer = Trainer(
    model=model,
    args=args,
    train_dataset=train_ds
)

# 3. Train
print("Training SetFit...")
start_train = time.time()
trainer.train()
train_time = time.time() - start_train

# 4. Threshold Tuning on Validation set
print("Tuning Thresholds on Validation set...")
y_val_probs = model.predict_proba(val_ds["text"])
# In case of pytorch tensor, convert to numpy
if hasattr(y_val_probs, "cpu"):
    y_val_probs = y_val_probs.cpu().numpy()
else:
    y_val_probs = np.array(y_val_probs)

thresholds = {}
for i, label_name in enumerate(labels):
    best_t = 0.5
    best_f1 = 0.0
    for t in np.arange(0.2, 0.85, 0.05):
        preds = (y_val_probs[:, i] >= t).astype(int)
        _, _, f1, _ = precision_recall_fscore_support(y_val[:, i], preds, average='binary', zero_division=0)
        if f1 > best_f1:
            best_f1 = f1
            best_t = t
    
    # If a class is never predicted or no positive samples in val, fallback to 0.5
    if best_f1 == 0.0:
        best_t = 0.5
    thresholds[label_name] = round(float(best_t), 3)

with open(f"{OUT_DIR}/thresholds.json", "w") as f:
    json.dump(thresholds, f, indent=4)
print(f"Tuned Thresholds: {thresholds}")

# 5. Evaluate on Test Set
print("Evaluating on Test Set...")
start_infer = time.time()
y_test_probs = model.predict_proba(test_ds["text"])
if hasattr(y_test_probs, "cpu"):
    y_test_probs = y_test_probs.cpu().numpy()
else:
    y_test_probs = np.array(y_test_probs)

infer_time_total = time.time() - start_infer
infer_time_per_sample = (infer_time_total / len(test_ds)) * 1000 # in ms

# Apply thresholds
y_pred = np.zeros_like(y_test_probs)
for i, label_name in enumerate(labels):
    t = thresholds[label_name]
    y_pred[:, i] = (y_test_probs[:, i] >= t).astype(int)

# Calculate Metrics
micro_p, micro_r, micro_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="micro", zero_division=0)
macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="macro", zero_division=0)
weighted_p, weighted_r, weighted_f1, _ = precision_recall_fscore_support(y_test, y_pred, average="weighted", zero_division=0)
h_loss = hamming_loss(y_test, y_pred)
exact_match = accuracy_score(y_test, y_pred)

class_report_dict = classification_report(y_test, y_pred, target_names=labels, output_dict=True, zero_division=0)
df_report = pd.DataFrame(class_report_dict).transpose()
df_report.to_csv(f"{OUT_DIR}/classification_report.csv", index=True)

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
    "Inference_Time_per_sample_ms": round(infer_time_per_sample, 4)
}

with open(f"{OUT_DIR}/metrics.json", "w") as f:
    json.dump(metrics, f, indent=4)

# Save SetFit Model
model.save_pretrained(f"{OUT_DIR}/model")

def get_dir_size(path):
    total = 0
    with os.scandir(path) as it:
        for entry in it:
            if entry.is_file():
                total += entry.stat().st_size
            elif entry.is_dir():
                total += get_dir_size(entry.path)
    return total

model_size = get_dir_size(f"{OUT_DIR}/model") / (1024 * 1024) # MB
metrics["Model_Size_MB"] = round(model_size, 2)
with open(f"{OUT_DIR}/metrics.json", "w") as f:
    json.dump(metrics, f, indent=4)

print("\n--- SETFIT EVALUATION COMPLETED ---")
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
ex_probs = model.predict_proba(examples)
if hasattr(ex_probs, "cpu"):
    ex_probs = ex_probs.cpu().numpy()
else:
    ex_probs = np.array(ex_probs)

for i, text in enumerate(examples):
    print(f"\nINPUT: {text}")
    
    pred_labels = []
    scores = []
    max_conf = 0
    for j, label_name in enumerate(labels):
        prob = float(ex_probs[i][j])
        if prob > max_conf:
            max_conf = prob
        if prob >= thresholds[label_name]:
            pred_labels.append(label_name)
            scores.append((label_name, round(prob, 3)))
            
    scores.sort(key=lambda x: x[1], reverse=True)
    requires_review = max_conf < 0.40 # Hardcoded simple fallback threshold for example
    
    print(f"PREDICTED ASPECTS: {pred_labels}")
    print(f"CONFIDENCE SCORES: {scores}")
    print(f"REQUIRES REVIEW: {requires_review}")
