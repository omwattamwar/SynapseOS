# SynapseOS — YOLO26n Computer Vision Foundation

> **Phase 1A** · Isolated pretrained inference · No training · No Flask integration yet

---

## 1. What is YOLO?

**YOLO** stands for **You Only Look Once**. It is a family of real-time object-detection models that can look at an image and, in a single forward pass, predict:

- **What** objects are in the image (class labels like "person", "chair", "crack").
- **Where** each object is (a bounding box around it).
- **How confident** the model is about each detection.

Unlike older approaches that scan an image many times, YOLO does it all at once — making it extremely fast and well-suited for real-time campus infrastructure monitoring.

---

## 2. Why does SynapseOS use YOLO?

SynapseOS manages campus infrastructure: buildings, classrooms, plumbing, electrical systems, and more. When a student or staff member submits a complaint with a photo (e.g., a broken window, a leaking pipe), we want the AI to **automatically detect the type of defect** visible in the image.

YOLO gives us:

| Benefit | Why it matters |
|---|---|
| **Real-time speed** | Analyse uploaded images instantly — no waiting. |
| **High accuracy** | State-of-the-art detection even on edge devices. |
| **Bounding boxes** | Pinpoint *where* in the image the defect is. |
| **Confidence scores** | Gauge how certain the model is. |

---

## 3. Why YOLO26n specifically?

SynapseOS uses **YOLO26n** — the *nano* variant of the YOLO v26 architecture released via the [Ultralytics](https://github.com/ultralytics/ultralytics) framework.

- **"26"** refers to the architecture version (latest at time of selection).
- **"n"** means *nano* — the smallest, fastest variant, ideal for a campus server that may not have a dedicated GPU.

This is the **fixed baseline** for SynapseOS and will not be swapped for another version without a deliberate project decision.

---

## 4. What is `yolo26n.pt`?

`yolo26n.pt` is a **pretrained weight file** in PyTorch format. It contains millions of numerical parameters that the neural network learned during training on a large general-purpose dataset called **COCO** (Common Objects in Context).

> **Important:** COCO is only the source of the model's *initial* general object-detection knowledge. It teaches the model what everyday objects look like (people, vehicles, furniture, etc.).
>
> **COCO is NOT the final SynapseOS infrastructure-defect training dataset.** Future phases will fine-tune this model on campus-specific defect data.

---

## 5. Pretrained inference vs. training

| | Pretrained Inference (Phase 1A) | Training / Fine-tuning (Future) |
|---|---|---|
| **What happens** | We load the existing `yolo26n.pt` weights and run the model on new images. | We feed the model thousands of labelled defect images so it learns campus-specific classes. |
| **Weights change?** | No — the weights are read-only. | Yes — the weights are updated to recognise new defect types. |
| **Requires a dataset?** | No — just an image to test on. | Yes — curated, labelled datasets (see §10). |
| **GPU required?** | Not strictly — CPU works for inference. | Strongly recommended for training efficiency. |

---

## 6. What are bounding boxes?

A **bounding box** is a rectangle drawn around a detected object. It is defined by four numbers:

```
(x1, y1) ──────────────────┐
│                           │
│       Detected Object     │
│                           │
└──────────────────── (x2, y2)
```

- `x1, y1` — top-left corner (pixels from the image origin).
- `x2, y2` — bottom-right corner.

These coordinates let the frontend highlight exactly *where* on the uploaded photo the model found something.

---

## 7. What is confidence?

**Confidence** is a number between `0.0` and `1.0` representing how sure the model is that a detection is correct.

- `0.91` → 91 % confident — very likely correct.
- `0.30` → 30 % confident — probably noise / uncertain.

A **confidence threshold** (default `0.25`) filters out low-confidence noise, only keeping detections the model is reasonably sure about.

---

## 8. What does this phase do?

Phase 1A establishes a **clean, isolated YOLO26n foundation**:

- ✅ Loads `yolo26n.pt` (auto-downloads if missing).
- ✅ Accepts an image (file path *or* raw bytes).
- ✅ Runs YOLO26n inference.
- ✅ Returns a standardised Python dictionary with classes, confidences, and bounding boxes.
- ✅ Handles all errors safely — never crashes the Flask app.
- ✅ Can be independently tested (`python test_yolo.py`).
- ✅ Does **not** touch any existing SynapseOS code.

---

## 9. What this phase does NOT do

| Not in Phase 1A | Planned Phase |
|---|---|
| Flask API endpoint (`POST /analyze-image`) | Phase 1B |
| Complaint-submission integration | Phase 1B / 1C |
| Evidence Fusion / XAI overlays | Phase 2 |
| YOLO fine-tuning / training | Phase 2 |
| Dataset preparation (MBDD2025 etc.) | Phase 2 |
| Digital Twin visual integration | Phase 3 |
| Maintenance / repair verification | Phase 3 |
| Telemetry & monitoring | Phase 3 |

---

## 10. Future fine-tuning datasets

Once Phase 1A is verified, the model will be fine-tuned on **three** datasets:

### 10.1 MBDD2025 (Multi-Building Defect Detection 2025)
A public benchmark dataset of building defects — cracks, spalling, corrosion, water damage, and structural deformations across diverse building types.

### 10.2 CUBIT-Det
A curated dataset focused on campus/university building infrastructure defects, providing labelled examples of plumbing leaks, electrical hazards, broken fixtures, and more.

### 10.3 SynapseOS-Campus Dataset
A custom, internally collected dataset of **real** complaint images from the SynapseOS platform, manually labelled by maintenance staff. This will be the most domain-relevant dataset and will be collected over the course of the platform's deployment.

> After fine-tuning, the model will move from detecting *general COCO objects* to detecting **campus-specific infrastructure defects**.

---

## 11. Future integration with complaint submission

In later phases, when a student uploads a photo with their complaint:

1. The image is sent to the `POST /analyze-image` endpoint.
2. YOLO26n detects visible defects and returns bounding boxes + confidences.
3. The detected defects are stored alongside the complaint in Firestore.
4. The frontend can highlight detected regions on the image.
5. Detected defect types may automatically classify or validate the complaint category.

---

## 12. Future Visual Evidence & Evidence Fusion

**Evidence Fusion** will combine:

- **Text analysis** (SetFit aspect classifier — already implemented).
- **Visual analysis** (YOLO26n detections — this module).
- **Multimodal analysis** (Gemini — already partially implemented).

The fused evidence will provide a richer, more reliable understanding of each complaint, reducing manual review and speeding up resolution.

---

## Directory structure

```
03_yolo_detector/
├── weights/            # yolo26n.pt lives here
│   └── yolo26n.pt      # (auto-downloaded on first run)
├── test_images/        # small images for local testing
├── outputs/            # inference outputs (optional saves)
├── ../api/services/vision_service.py   # VisionService class (moved here for API integration)
├── test_yolo.py        # Independent test script
└── README.md           # This file
```

---

## Quick start

```bash
cd synapseos-ml/03_yolo_detector
pip install ultralytics pillow opencv-python   # if not already installed
python test_yolo.py
```

The first run will auto-download `yolo26n.pt` (~6 MB) into `weights/`.
