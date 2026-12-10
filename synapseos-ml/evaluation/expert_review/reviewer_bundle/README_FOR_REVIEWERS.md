# SYNAPSEOS — INDEPENDENT EXPERT REVIEWER INSTRUCTIONS

## 1. Study Overview and Double-Blind Ethics

Welcome to the independent expert evaluation for campus facility maintenance triage and duplicate report resolution. 

This study is conducted under strict **double-blind evaluation protocols**:
- **Blinded to Artificial Intelligence**: You have received zero outputs, predictions, or feature importances from any automated decision systems, language models (Gemini), computer vision detectors (YOLO), or formulaic priority indices.
- **Blinded to Student Demographics**: All student names, academic departments, semesters, and genders have been stripped from the records.
- **Blinded to Historical Annotations**: You do not have access to any external or previously assigned category, department, or severity labels.

Your independent professional judgment will establish the reference ground truth against which decision pipelines will be evaluated. Please perform your assessments independently without conferring with other reviewers.

---

## 2. Reviewer Identification & Packets

You have been assigned one of three reviewer codes: `EXPERT_01`, `EXPERT_02`, or `EXPERT_03`.

Your review packet contains two files:
1. `case_packets_blinded.json`: 59 single-complaint operational triage tasks.
2. `duplicate_pairs_blinded.json`: 120 pairwise duplicate incident resolution tasks.

---

## 3. Task 1: Single-Complaint Operational Triage

In `case_packets_blinded.json`, you are presented with 59 individual student infrastructure complaints. For each case, evaluate the text description and timestamp, then populate the five fields under `reviewer_response`:

```json
"reviewer_response": {
  "expert_priority_tier": "URGENT | HIGH | STANDARD | ROUTINE",
  "expert_priority_score_estimate": 0-100,
  "safety_action": "NO_IMMEDIATE_ACTION | ROUTINE_MAINTENANCE | PRIORITY_MAINTENANCE | IMMEDIATE_INSPECTION | EMERGENCY_RESPONSE",
  "confidence": "LOW | MEDIUM | HIGH",
  "rationale": "Free-text explanation of engineering rationale (min 10 characters)"
}
```

### A. Primary Urgency Tier (`expert_priority_tier`)
Your primary judgment is categorical. Select one tier:
- **`URGENT`** (P1): Active life-safety hazard, immediate environmental threat, or structural compromise (e.g., exposed live wiring, gas leak, flooding threatening electrical gear, structural ceiling failure). Target response: **< 1 hour**.
- **`HIGH`** (P2): Critical service interruption disabling core university operations or major teaching spaces for large groups (e.g., power failure across lab building, primary lecture projector failure during exams, disabled access for mobility-impaired occupants). Target response: **2–4 hours**.
- **`STANDARD`** (P3): Routine equipment malfunction or minor maintenance requirement confined to single rooms or non-critical areas (e.g., blurry projector in single classroom, damaged whiteboard, malfunctioning fan/AC, leaking restroom tap). Target response: **24–48 hours**.
- **`ROUTINE`** (P4): Cosmetic defects, general housekeeping, scheduled preventive maintenance, non-hazardous cleanliness issues, or general administrative suggestions. Target response: **Next scheduled cycle**.

### B. Secondary Priority Score Estimate (`expert_priority_score_estimate`)
Provide a continuous score from **0 to 100**:
- `0–25`: Minor routine task / non-urgent cosmetic issue.
- `26–50`: Standard operational defect.
- `51–75`: High-priority operational failure.
- `76–100`: Critical life-safety emergency.
*Note: Do NOT attempt to reverse-engineer automated formulas or weights. Provide your intuitive professional assessment.*

### C. Recommended Safety Action Protocol (`safety_action`)
Select the appropriate operational dispatch response:
- `NO_IMMEDIATE_ACTION`: Non-actionable or purely administrative request.
- `ROUTINE_MAINTENANCE`: Standard work-order queued for normal maintenance rounds.
- `PRIORITY_MAINTENANCE`: Expedited technician dispatch within the day.
- `IMMEDIATE_INSPECTION`: On-site engineering inspection required before work order is authorized.
- `EMERGENCY_RESPONSE`: Immediate physical dispatch and facility isolation (e.g., cut power, evacuate).

### D. Confidence Rating (`confidence`)
- `LOW`: Text is sparse, ambiguous, or lacks specific location/failure descriptions.
- `MEDIUM`: Sufficient detail to form a reasonable triage decision with minor ambiguities.
- `HIGH`: Unambiguous description of specific infrastructure failure and affected location.

### E. Professional Rationale (`rationale`)
Provide a concise engineering justification (10 to 1,000 characters) citing the physical symptoms, safety implications, or operational impact that determined your triage decision.

---

## 4. Task 2: Dedicated Pairwise Duplicate Resolution

In `duplicate_pairs_blinded.json`, you are presented with 120 pairs of complaints (labeled `case_a` and `case_b`). For each pair, determine whether both reports describe the same physical problem and should be merged to avoid redundant technician dispatch.

Populate the three fields under `reviewer_response`:

```json
"reviewer_response": {
  "duplicate_relationship": "ACTIONABLE_DUPLICATE | POSSIBLE_DUPLICATE | NOT_DUPLICATE | INSUFFICIENT_INFORMATION",
  "confidence": "LOW | MEDIUM | HIGH",
  "rationale": "Free-text explanation of decision (min 5 characters)"
}
```

### A. Relationship Classification (`duplicate_relationship`)
- **`ACTIONABLE_DUPLICATE`** (Exact Duplicate):
  Both complaints report the **identical physical defect or incident at the exact same location**. Merging into a single work order is directly actionable to prevent sending two technicians to fix the same fixture.
- **`POSSIBLE_DUPLICATE`** (Related Same Issue):
  Both reports refer to the **same underlying problem or defect**, but slight variations in wording, timing, or perspective leave open the possibility that they are separate concurrent defects.
- **`NOT_DUPLICATE`** (Unrelated):
  The complaints clearly report **distinct physical equipment, different rooms/locations, or unrelated campus issues**.
- **`INSUFFICIENT_INFORMATION`**:
  Available text descriptions **lack sufficient spatial or equipment details** to determine whether the issues are duplicates. Also use this option when two complaints share only a general building or facility name without enough evidence of a shared defect.

### B. Confidence Rating (`confidence`)
- `LOW`: Vague descriptions; difficult to tell whether locations or items match.
- `MEDIUM`: Moderate certainty based on vocabulary overlap or location context.
- `HIGH`: Unambiguous match or clear distinction between physical items.

### C. Decision Rationale (`rationale`)
Provide a brief justification (5 to 1,000 characters) explaining why the complaints are or are not duplicate incidents.

---

## 5. Submission & Cryptographic Integrity

1. Complete all `reviewer_response` objects directly in your copy of `case_packets_blinded.json` and `duplicate_pairs_blinded.json`.
2. Do **NOT** modify or delete any `case_id`, `pair_id`, `complaint_description`, or `timestamp` fields.
3. Keep all responses strictly independent until after formal data collection is complete.
4. The review packet distribution has been cryptographically signed and frozen with SHA-256 hashes to guarantee post-annotation data integrity.
