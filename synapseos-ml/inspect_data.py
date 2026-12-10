import pandas as pd
from sklearn.preprocessing import MultiLabelBinarizer

train_df = pd.read_csv("02_aspect_classifier/data/university_students_complaints_train.csv")
test_df = pd.read_csv("02_aspect_classifier/data/university_students_complaints_test.csv")
df = pd.concat([train_df, test_df])

print(f"1. Dataset path: 02_aspect_classifier/data/")
print(f"2. Total rows: {len(df)} (Train: {len(train_df)}, Test: {len(test_df)})")
print(f"3. Available columns: {list(df.columns)}")
print(f"4. Input text column: Complaint_Description")

def parse_aspects(aspect_str):
    if pd.isna(aspect_str):
        return []
    return [a.strip() for a in str(aspect_str).split("|") if a.strip()]

df["aspect_list"] = df["Aspects"].apply(parse_aspects)
mlb = MultiLabelBinarizer()
labels = mlb.fit_transform(df["aspect_list"])

print(f"5. Number of labels: {len(mlb.classes_)}")
print(f"6. Exact label names: {list(mlb.classes_)}")

positives = labels.sum(axis=0)
negatives = len(df) - positives

print("7. Positives per label:")
for cls, pos in zip(mlb.classes_, positives):
    print(f"   - {cls}: {pos}")

print("8. Negatives per label:")
for cls, neg in zip(mlb.classes_, negatives):
    print(f"   - {cls}: {neg}")

less_than_5 = [cls for cls, pos in zip(mlb.classes_, positives) if pos < 5]
less_than_10 = [cls for cls, pos in zip(mlb.classes_, positives) if pos < 10]
less_than_20 = [cls for cls, pos in zip(mlb.classes_, positives) if pos < 20]

print(f"9. Labels with <5 positives: {less_than_5}")
print(f"10. Labels with <10 positives: {less_than_10}")
print(f"11. Labels with <20 positives: {less_than_20}")
print("12. Current train/test methodology: 273 Train, 59 Test (already split, loaded from HF dataset directly).")
