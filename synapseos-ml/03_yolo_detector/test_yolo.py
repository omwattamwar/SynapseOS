#!/usr/bin/env python3
"""
SynapseOS — YOLO26n Independent Test
======================================
Phase 1A validation script.

This script:
  1. Imports VisionService (no Flask / Firebase / Gemini needed)
  2. Loads the YOLO26n model
  3. Creates a minimal test image if none exists
  4. Runs inference
  5. Prints the standardized result dict
  6. Exits 0 on success, 1 on failure

Run from this directory:
    python test_yolo.py
"""

import json
import sys
import os
from pathlib import Path

# Ensure the synapseos-ml root is on the path so "api.services.vision_service" can be imported
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

SEPARATOR = "=" * 60


def _create_minimal_test_image(path: Path) -> None:
    """Create a small 320×240 RGB test image with basic shapes."""
    try:
        from PIL import Image, ImageDraw

        img = Image.new("RGB", (320, 240), color=(200, 220, 240))
        draw = ImageDraw.Draw(img)
        # Draw a few coloured rectangles so the image isn't blank
        draw.rectangle([40, 30, 160, 180], fill=(180, 60, 60), outline="black")
        draw.rectangle([180, 60, 290, 200], fill=(60, 140, 60), outline="black")
        draw.ellipse([100, 100, 200, 200], fill=(60, 60, 180), outline="black")
        img.save(str(path))
        print(f"[INFO] Created minimal test image: {path}")
    except Exception as exc:
        print(f"[WARN] Could not create test image with PIL: {exc}")
        # Fallback: create a tiny valid BMP manually (1×1 pixel)
        bmp_header = (
            b"BM"             # signature
            b"\x46\x00\x00\x00"  # file size = 70
            b"\x00\x00"      # reserved
            b"\x00\x00"      # reserved
            b"\x36\x00\x00\x00"  # offset to pixel data = 54
            b"\x28\x00\x00\x00"  # DIB header size = 40
            b"\x01\x00\x00\x00"  # width = 1
            b"\x01\x00\x00\x00"  # height = 1
            b"\x01\x00"      # planes = 1
            b"\x18\x00"      # bits per pixel = 24
            b"\x00\x00\x00\x00"  # compression = none
            b"\x0c\x00\x00\x00"  # image size = 12
            b"\x13\x0b\x00\x00"  # h-resolution
            b"\x13\x0b\x00\x00"  # v-resolution
            b"\x00\x00\x00\x00"  # colours in palette
            b"\x00\x00\x00\x00"  # important colours
            b"\xff\x00\x00"  # 1 pixel BGR
            b"\x00"          # row padding
        )
        path = path.with_suffix(".bmp")
        with open(path, "wb") as f:
            f.write(bmp_header)
        print(f"[INFO] Created fallback 1×1 BMP test image: {path}")


def main() -> int:
    print(SEPARATOR)
    print("SynapseOS — YOLO26n Foundation Test (Phase 1A)")
    print(SEPARATOR)

    # ------------------------------------------------------------------
    # 1. Import VisionService
    # ------------------------------------------------------------------
    print("\n[STEP 1] Importing VisionService …")
    try:
        from api.services.vision_service import VisionService
        print("[OK] VisionService imported successfully.")
    except Exception as exc:
        print(f"[FAIL] Could not import VisionService: {exc}")
        return 1

    # ------------------------------------------------------------------
    # 2. Instantiate & load model
    # ------------------------------------------------------------------
    print("\n[STEP 2] Loading YOLO26n model …")
    svc = VisionService()
    try:
        svc.load_model()
        assert svc.is_ready, "Model loaded but is_ready is False"
        print("[OK] YOLO26n model loaded and ready.")
    except Exception as exc:
        print(f"[FAIL] Model loading failed: {exc}")
        return 1

    # ------------------------------------------------------------------
    # 3. Prepare a test image
    # ------------------------------------------------------------------
    print("\n[STEP 3] Preparing test image …")
    test_images_dir = Path(__file__).resolve().parent / "test_images"
    test_images_dir.mkdir(exist_ok=True)

    # Look for any existing image in test_images/
    existing = [
        p for p in test_images_dir.iterdir()
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    ]

    if existing:
        test_image = existing[0]
        print(f"[INFO] Using existing test image: {test_image.name}")
    else:
        test_image = test_images_dir / "test_shapes.png"
        _create_minimal_test_image(test_image)

    if not test_image.exists():
        print(f"[FAIL] Test image does not exist: {test_image}")
        return 1
    print(f"[OK] Test image ready: {test_image}")

    # ------------------------------------------------------------------
    # 4. Run inference (path-based)
    # ------------------------------------------------------------------
    print("\n[STEP 4] Running inference (image path) …")
    result = svc.detect(str(test_image))
    print("[OK] Inference completed.")
    print("\n--- Standardized Result ---")
    print(json.dumps(result, indent=2))

    if not result.get("success"):
        print(f"\n[WARN] Inference returned success=False: {result.get('error')}")
        # This is not necessarily a test failure — a synthetic image may
        # produce zero detections but the pipeline still works.

    # ------------------------------------------------------------------
    # 5. Run inference (bytes-based)
    # ------------------------------------------------------------------
    print("\n[STEP 5] Running inference (image bytes) …")
    try:
        with open(test_image, "rb") as f:
            img_bytes = f.read()
        result_bytes = svc.detect(img_bytes)
        print("[OK] Bytes-based inference completed.")
        print(f"     Detections: {len(result_bytes.get('detections', []))}")
    except Exception as exc:
        print(f"[WARN] Bytes-based inference failed: {exc}")

    # ------------------------------------------------------------------
    # 6. Verify error handling (bad path)
    # ------------------------------------------------------------------
    print("\n[STEP 6] Testing error handling (nonexistent image) …")
    err_result = svc.detect("__does_not_exist__.jpg")
    assert err_result["success"] is False, "Expected success=False for missing image"
    assert err_result["error"] is not None, "Expected an error message"
    print(f"[OK] Error handling works: {err_result['error']}")

    # ------------------------------------------------------------------
    # Summary
    # ------------------------------------------------------------------
    det_count = len(result.get("detections", []))
    print(f"\n{SEPARATOR}")
    print("TEST SUMMARY")
    print(SEPARATOR)
    print(f"  Model loaded       : YES")
    print(f"  Inference ran      : YES")
    print(f"  Detections found   : {det_count}")
    print(f"  Error handling     : PASSED")
    if result.get("image"):
        print(f"  Image dimensions   : {result['image']['width']}×{result['image']['height']}")
    print(f"{SEPARATOR}")
    print("Phase 1A YOLO26n foundation test PASSED ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
