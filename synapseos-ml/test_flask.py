import sys, os
sys.path.insert(0, 'api')
import app
print("VISION SERVICE:", app.vision_service)
print("SLA SERVICE:", app.model_sla)
print("ASPECT SERVICE:", app.aspect_service)
print("Is VisionService ready? (should be False):", app.vision_service.is_ready)
