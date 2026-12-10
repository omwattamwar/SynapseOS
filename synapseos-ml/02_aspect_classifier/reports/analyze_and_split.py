import pandas as pd
import numpy as np
import json
import os
from sklearn.preprocessing import MultiLabelBinarizer
from iterstrat.ml_stratifiers import MultilabelStratifiedShuffleSplit

# Directories
DATA_DIR = "../data"
REPORTS_DIR = "../reports"
os.makedirs(REPORTS_DIR, exist_ok=True)

# 1. Load Data
df_train_orig = pd.read_csv(f"{DATA_DIR}/university_students_complaints_train.csv")
df_test_orig = pd.read_csv(f"{DATA_DIR}/university_students_complaints_test.csv")
df = pd.concat([df_train_orig, df_test_orig]).reset_index(drop=True)

# Parse aspects
def parse_aspects(aspect_str):
    if pd.isna(aspect_str): return []
    return [a.strip() for a in str(aspect_str).split("|") if a.strip()]

df["aspect_list"] = df["Aspects"].apply(parse_aspects)
mlb = MultiLabelBinarizer()
y = mlb.fit_transform(df["aspect_list"])
labels = mlb.classes_

# ==========================================
# STEP 2: DATASET AUDIT
# ==========================================
num_samples = len(df)
num_labels = len(labels)
text_col = df["Complaint_Description"]

# Text stats
null_texts = text_col.isna().sum()
duplicate_texts = text_col.duplicated().sum()
lengths = text_col.dropna().astype(str).apply(lambda x: len(x.split()))
avg_len = lengths.mean()
med_len = lengths.median()

# Label stats
label_counts = y.sum(axis=1) # Labels per sample
cardinality = label_counts.mean()
density = cardinality / num_labels
single_label_pct = (label_counts == 1).mean() * 100
multi_label_pct = (label_counts > 1).mean() * 100

# Per class stats
positives = y.sum(axis=0)
negatives = num_samples - positives
pos_pct = (positives / num_samples) * 100
imbalance_ratio = np.where(positives > 0, negatives / positives, np.inf)

label_stats = pd.DataFrame({
    "Label": labels,
    "Positive Samples": positives,
    "Negative Samples": negatives,
    "Positive %": pos_pct,
    "Imbalance Ratio": imbalance_ratio
})
label_stats = label_stats.sort_values("Positive Samples", ascending=False)
label_stats.to_csv(f"{REPORTS_DIR}/label_statistics.csv", index=False)
label_stats.to_csv(f"{REPORTS_DIR}/class_distribution.csv", index=False) # Redundant as requested

dataset_analysis = {
    "Total Samples": int(num_samples),
    "Null Text Rows": int(null_texts),
    "Duplicate Complaint Texts": int(duplicate_texts),
    "Average Complaint Length (words)": round(avg_len, 2),
    "Median Complaint Length (words)": round(med_len, 2),
    "Label Cardinality (avg labels/sample)": round(cardinality, 3),
    "Label Density": round(density, 4),
    "Single-Label Complaints (%)": round(single_label_pct, 2),
    "Multi-Label Complaints (%)": round(multi_label_pct, 2)
}

with open(f"{REPORTS_DIR}/dataset_analysis.json", "w") as f:
    json.dump(dataset_analysis, f, indent=4)

df_analysis = pd.DataFrame([dataset_analysis])
df_analysis.to_csv(f"{REPORTS_DIR}/dataset_analysis.csv", index=False)

# ==========================================
# STEP 3: MULTILABEL-AWARE SPLIT
# ==========================================
print("Auditing completed. Attempting Multilabel Stratified Split...")

# Identify extreme rare labels (<2 positives)
rare_labels = [labels[i] for i, pos in enumerate(positives) if pos < 2]
print(f"Extremely rare labels (<2 positives) preventing perfect stratification: {rare_labels}")

# MultilabelStratifiedShuffleSplit gracefully handles 1-sample cases by assigning them to train or test 
# based on internal random state, but to ensure they stay in train, we manually isolate them if needed.
# Since we have only 332 samples, we will just use MSSS directly and check if the single sample is in train.

msss = MultilabelStratifiedShuffleSplit(n_splits=1, test_size=0.2, random_state=42)

try:
    for train_index, test_index in msss.split(df.values, y):
        df_train = df.iloc[train_index].copy()
        df_test = df.iloc[test_index].copy()
        y_train = y[train_index]
        y_test = y[test_index]
        
    print(f"Stratification Successful! Train size: {len(df_train)}, Test size: {len(df_test)}")
    
    # Check if 'Registration' is in train
    reg_idx = list(labels).index("Registration")
    if y_train[:, reg_idx].sum() == 0:
        print("WARNING: 'Registration' was placed in the test set. Swapping one sample to fix it.")
        # Find it in test
        for i, idx in enumerate(test_index):
            if y[idx, reg_idx] == 1:
                # Swap it with a random train sample that has NO rare labels
                # (Simplified: just move it to train and move a common one to test)
                test_index_list = list(test_index)
                train_index_list = list(train_index)
                
                rare_sample_idx = test_index_list.pop(i)
                train_index_list.append(rare_sample_idx)
                
                # Pop first train sample
                normal_sample_idx = train_index_list.pop(0)
                test_index_list.append(normal_sample_idx)
                
                df_train = df.iloc[train_index_list].copy()
                df_test = df.iloc[test_index_list].copy()
                break

except Exception as e:
    print(f"MSSS Failed: {e}. Falling back to standard random split.")
    from sklearn.model_selection import train_test_split
    df_train, df_test = train_test_split(df, test_size=0.2, random_state=42)

df_train.drop(columns=["aspect_list"]).to_csv(f"{DATA_DIR}/stratified_train.csv", index=False)
df_test.drop(columns=["aspect_list"]).to_csv(f"{DATA_DIR}/stratified_test.csv", index=False)

print("Split generated and saved successfully without modifying original datasets.")
