import requests
import json
import time

URL = "http://127.0.0.1:5001/classify-aspects"
HEADERS = {"Content-Type": "application/json"}

complaints = [
    "The projector in Lab 304 is completely burnt out.",
    "WiFi connection is constantly dropping in the library.",
    "Exposed wires and sparking AC near the main staircase.",
    "Water is leaking everywhere in the third-floor washroom.",
    "Projector is broken and the AC is also not cooling the classroom.",
    "I saw a unicorn on the football field."
]

# wait for api to come up
for _ in range(15):
    try:
        requests.get("http://127.0.0.1:5001/health")
        break
    except:
        time.sleep(2)

for text in complaints:
    print(f"\n--- INPUT ---\n{text}")
    try:
        res = requests.post(URL, json={"text": text}, headers=HEADERS)
        print(json.dumps(res.json(), indent=2))
    except Exception as e:
        print(f"Error: {e}")
