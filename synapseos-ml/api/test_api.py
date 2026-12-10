import requests
import json
import time

BASE_URL = "http://localhost:5001"
from pathlib import Path
IMG_PATH = str((Path(__file__).resolve().parent.parent / "03_yolo_detector" / "test_images" / "test_shapes.png").resolve())

def test_endpoint(name, func):
    print(f"\n[TEST] {name}")
    try:
        func()
        print(" -> PASS")
    except AssertionError as e:
        print(f" -> FAIL: {e}")
    except Exception as e:
        print(f" -> ERROR: {e}")

# Wait for server
print("Waiting for server...")
for i in range(20):
    try:
        r = requests.get(f"{BASE_URL}/health")
        if r.status_code == 200:
            break
    except:
        time.sleep(1)

def t11_health():
    r = requests.get(f"{BASE_URL}/health")
    assert r.status_code == 200, r.status_code
    j = r.json()
    assert "sla_model" in j and "aspect_model" in j

def t12_predict_sla():
    r = requests.post(f"{BASE_URL}/predict-sla", json={"issue_category": "Electrical"})
    assert r.status_code == 200, r.status_code
    assert "sla_days" in r.json()

def t13_classify_aspects():
    r = requests.post(f"{BASE_URL}/classify-aspects", json={"text": "AC broken"})
    assert r.status_code == 200, r.status_code
    assert "aspects" in r.json()

def t1_valid_png():
    with open(IMG_PATH, 'rb') as f:
        r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test.png", f, "image/png")})
    assert r.status_code == 200, r.status_code
    j = r.json()
    assert j["success"] is True
    assert j["error"] is None

def t2_valid_jpeg():
    # pretend the PNG is a JPEG, PIL handles it
    with open(IMG_PATH, 'rb') as f:
        r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test.jpg", f, "image/jpeg")})
    assert r.status_code == 200, r.status_code

def t3_4_detections():
    with open(IMG_PATH, 'rb') as f:
        r = requests.post(f"{BASE_URL}/analyze-image", files={"image": f})
    j = r.json()
    assert type(j["detections"]) == list

def t5_missing_field():
    r = requests.post(f"{BASE_URL}/analyze-image", files={"wrong_field": ("test.png", b"123")})
    assert r.status_code == 400
    j = r.json()
    assert j["success"] is False
    assert j["error"]["code"] == "MISSING_IMAGE"

def t6_empty_file():
    r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test.png", b"")})
    assert r.status_code == 400
    j = r.json()
    assert j["error"]["code"] == "EMPTY_IMAGE"

def t7_invalid_bytes():
    r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test.png", b"random garbage bytes")})
    assert r.status_code == 415, r.status_code
    j = r.json()
    assert j["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"

def t8_unsupported_type():
    r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test.txt", b"hello txt file", "text/plain")})
    assert r.status_code == 415

def t9_oversized():
    huge_bytes = b"0" * (11 * 1024 * 1024) # 11MB
    r = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("huge.png", huge_bytes)})
    assert r.status_code == 413, r.status_code
    assert r.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"

def t10_multiple():
    with open(IMG_PATH, 'rb') as f:
        b = f.read()
    r1 = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test1.png", b)})
    r2 = requests.post(f"{BASE_URL}/analyze-image", files={"image": ("test2.png", b)})
    assert r1.status_code == 200
    assert r2.status_code == 200

test_endpoint("11. Existing /health", t11_health)
test_endpoint("12. Existing /predict-sla", t12_predict_sla)
test_endpoint("13. Existing /classify-aspects", t13_classify_aspects)

test_endpoint("5. Missing image field", t5_missing_field)
test_endpoint("6. Empty file", t6_empty_file)
test_endpoint("7. Random invalid bytes", t7_invalid_bytes)
test_endpoint("8. Unsupported file type", t8_unsupported_type)
test_endpoint("9. Oversized upload", t9_oversized)

test_endpoint("1. Valid PNG", t1_valid_png)
test_endpoint("2. Valid JPEG", t2_valid_jpeg)
test_endpoint("3 & 4. Zero/Coco detections", t3_4_detections)
test_endpoint("10. Multiple sequential", t10_multiple)

