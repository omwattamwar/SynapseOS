import pandas as pd
import numpy as np
import torch
import os
import matplotlib.pyplot as plt
from torch.utils.data import Dataset
from transformers import (
    DistilBertTokenizerFast,
    DistilBertForSequenceClassification,
    Trainer,
    TrainingArguments
)
from sklearn.metrics import precision_recall_fscore_support, hamming_loss
from sklearn.preprocessing import MultiLabelBinarizer

os.makedirs("../artifacts/final", exist_ok=True)
os.makedirs("../artifacts/logs", exist_ok=True)

print("=" * 60)
print("Loading dataset...")
print("=" * 60)

train_df = pd.read_csv("../data/university_students_complaints_train.csv")
test_df = pd.read_csv("../data/university_students_complaints_test.csv")

print(f"Train samples: {len(train_df)}")
print(f"Test samples:  {len(test_df)}")
print(f"Columns: {list(train_df.columns)}")

def parse_aspects(aspect_str):
    if pd.isna(aspect_str):
        return []
    return [a.strip() for a in str(aspect_str).split("|") if a.strip()]

train_df["aspect_list"] = train_df["Aspects"].apply(parse_aspects)
test_df["aspect_list"] = test_df["Aspects"].apply(parse_aspects)

mlb = MultiLabelBinarizer()
train_labels = mlb.fit_transform(train_df["aspect_list"])
test_labels = mlb.transform(test_df["aspect_list"])

print(f"\nNumber of aspect classes: {len(mlb.classes_)}")
print(f"Classes: {list(mlb.classes_)}")

aspect_counts = pd.Series([a for lst in train_df["aspect_list"] for a in lst]).value_counts()
plt.figure(figsize=(12, 6))
aspect_counts.plot(kind="bar", color="#2563EB")
plt.title("Complaint Aspect Distribution (Train Set)")
plt.xlabel("Aspect")
plt.ylabel("Count")
plt.tight_layout()
plt.savefig("../artifacts/aspect_distribution.png", dpi=150)
print("Saved: artifacts/aspect_distribution.png")

tokenizer = DistilBertTokenizerFast.from_pretrained("distilbert-base-uncased")

class ComplaintDataset(Dataset):
    def __init__(self, texts, labels, tokenizer, max_len=128):
        self.texts = texts
        self.labels = labels
        self.tokenizer = tokenizer
        self.max_len = max_len

    def __len__(self):
        return len(self.texts)

    def __getitem__(self, idx):
        enc = self.tokenizer(
            self.texts[idx],
            truncation=True,
            padding="max_length",
            max_length=self.max_len,
            return_tensors="pt"
        )
        return {
            "input_ids": enc["input_ids"].squeeze(),
            "attention_mask": enc["attention_mask"].squeeze(),
            "labels": torch.tensor(self.labels[idx], dtype=torch.float)
        }

train_dataset = ComplaintDataset(train_df["Complaint_Description"].tolist(), train_labels, tokenizer)
test_dataset = ComplaintDataset(test_df["Complaint_Description"].tolist(), test_labels, tokenizer)

model = DistilBertForSequenceClassification.from_pretrained(
    "distilbert-base-uncased",
    num_labels=len(mlb.classes_),
    problem_type="multi_label_classification"
)

def compute_metrics(eval_pred):
    logits, labels = eval_pred
    probs = torch.sigmoid(torch.tensor(logits)).numpy()
    preds = (probs > 0.5).astype(int)
    precision, recall, f1, _ = precision_recall_fscore_support(labels, preds, average="micro", zero_division=0)
    _, _, macro_f1, _ = precision_recall_fscore_support(labels, preds, average="macro", zero_division=0)
    return {
        "micro_precision": precision,
        "micro_recall": recall,
        "micro_f1": f1,
        "macro_f1": macro_f1,
        "hamming_loss": hamming_loss(labels, preds)
    }

args = TrainingArguments(
    output_dir="../artifacts/checkpoints",
    num_train_epochs=10,
    per_device_train_batch_size=8,
    per_device_eval_batch_size=16,
    learning_rate=2e-5,
    warmup_steps=50,
    weight_decay=0.01,
    logging_steps=5,
    eval_strategy="epoch",
    save_strategy="epoch",
    load_best_model_at_end=True,
    metric_for_best_model="micro_f1",
    report_to="none"
)

trainer = Trainer(
    model=model,
    args=args,
    train_dataset=train_dataset,
    eval_dataset=test_dataset,
    compute_metrics=compute_metrics
)

print("\n" + "=" * 60)
print("Starting training...")
print("=" * 60)
trainer.train()

trainer.save_model("../artifacts/final")
tokenizer.save_pretrained("../artifacts/final")
print("\nModel saved to artifacts/final/")

preds_output = trainer.predict(test_dataset)
probs = torch.sigmoid(torch.tensor(preds_output.predictions)).numpy()
preds = (probs > 0.5).astype(int)

print("\n" + "=" * 60)
print("PER-CLASS RESULTS")
print("=" * 60)
for i, cls in enumerate(mlb.classes_):
    p, r, f1, sup = precision_recall_fscore_support(
        test_labels[:, i], preds[:, i], average="binary", zero_division=0
    )
    print(f"{cls:20s} | P: {p:.3f} | R: {r:.3f} | F1: {f1:.3f} | Support: {sup}")

print("\n" + "=" * 60)
print("SAMPLE PREDICTIONS")
print("=" * 60)
for i in range(min(5, len(test_df))):
    text = test_df["Complaint_Description"].iloc[i]
    true_aspects = test_df["aspect_list"].iloc[i]
    pred_aspects = [mlb.classes_[j] for j in range(len(mlb.classes_)) if preds[i][j] == 1]
    confidences = [(mlb.classes_[j], round(float(probs[i][j]), 3)) for j in range(len(mlb.classes_)) if probs[i][j] > 0.2]
    print(f"\nText: {text[:150]}...")
    print(f"True: {true_aspects}")
    print(f"Pred: {pred_aspects}")
    print(f"Confidences: {confidences}")
