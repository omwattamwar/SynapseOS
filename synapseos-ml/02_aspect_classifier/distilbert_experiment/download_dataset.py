from datasets import load_dataset
import os

os.makedirs("../data", exist_ok=True)

print("Downloading university-students-complaints dataset...")
ds = load_dataset("alaminxpro/university-students-complaints")

ds["train"].to_csv("../data/university_students_complaints_train.csv", index=False)
ds["test"].to_csv("../data/university_students_complaints_test.csv", index=False)

print(f"Train samples: {len(ds['train'])}")
print(f"Test samples:  {len(ds['test'])}")
print("Files saved to 02_aspect_classifier/data/")
