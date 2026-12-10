"""
SynapseOS — YOLO26n Vision Service
===================================
Phase 1A: Isolated computer-vision foundation.

This module provides a VisionService class that:
  - Loads the YOLO26n pretrained model (once, lazily)
  - Accepts an image (path or bytes)
  - Runs object-detection inference
  - Returns a standardized result dictionary

The model is used for inference only — no training occurs here.
"""

import os
import io
import logging
from pathlib import Path
from typing import Optional, Union

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Resolve the deterministic weights directory
# ---------------------------------------------------------------------------
_WEIGHTS_DIR = Path(__file__).resolve().parent.parent.parent / "03_yolo_detector" / "weights"
_MODEL_FILENAME = "yolo26n.pt"
_MODEL_PATH = _WEIGHTS_DIR / _MODEL_FILENAME


def _build_error_response(error_msg: str) -> dict:
    """Return the standardized error response."""
    return {
        "success": False,
        "model": "yolo26n",
        "model_type": "object_detection",
        "detections": [],
        "image": None,
        "error": str(error_msg),
    }


class VisionService:
    """YOLO26n object-detection service for SynapseOS.

    Usage::

        svc = VisionService()
        result = svc.detect("path/to/image.jpg")
    """

    def __init__(self, weights_path: Optional[Union[str, Path]] = None):
        """
        Parameters
        ----------
        weights_path : str or Path, optional
            Explicit path to ``yolo26n.pt``.  When *None* the default
            ``03_yolo_detector/weights/yolo26n.pt`` is used.
        """
        self._weights_path = Path(weights_path) if weights_path else _MODEL_PATH
        self._model = None  # lazy-loaded

    # ------------------------------------------------------------------
    # Model loading
    # ------------------------------------------------------------------
    def _ensure_model(self) -> None:
        """Load the YOLO26n model if it has not been loaded yet.

        Ultralytics will auto-download ``yolo26n.pt`` when the file is
        not found at the requested path.  After download the weight file
        is moved into the deterministic weights directory so future runs
        find it there.
        """
        if self._model is not None:
            return

        try:
            from ultralytics import YOLO  # local import — keeps startup fast
        except ImportError as exc:
            raise RuntimeError(
                "The 'ultralytics' package is required but not installed. "
                "Install it with: pip install ultralytics"
            ) from exc

        weights = self._weights_path

        # If the weight file doesn't exist at the deterministic path,
        # let Ultralytics download it by name and then move it.
        if not weights.exists():
            logger.info(
                "Weight file not found at %s — downloading via Ultralytics …",
                weights,
            )
            os.makedirs(weights.parent, exist_ok=True)

            # Ultralytics downloads to CWD or its cache when given just
            # the model name.  We load by name, then copy the resolved
            # path into our weights dir.
            model = YOLO(_MODEL_FILENAME)
            downloaded = Path(model.ckpt_path).resolve()

            if downloaded != weights.resolve():
                import shutil
                shutil.copy2(str(downloaded), str(weights))
                logger.info("Copied weight file to %s", weights)

            self._model = model
        else:
            logger.info("Loading YOLO26n from %s", weights)
            self._model = YOLO(str(weights))

        logger.info("YOLO26n model loaded successfully.")

    @property
    def is_ready(self) -> bool:
        """Return True if the model has been loaded."""
        return self._model is not None

    def load_model(self) -> None:
        """Eagerly load the model (useful for startup checks)."""
        self._ensure_model()

    # ------------------------------------------------------------------
    # Inference
    # ------------------------------------------------------------------
    def detect(
        self,
        image: Union[str, Path, bytes],
        confidence_threshold: float = 0.25,
    ) -> dict:
        """Run YOLO26n object detection on *image*.

        Parameters
        ----------
        image : str, Path, or bytes
            File path to an image **or** raw image bytes (e.g. from an
            upload).
        confidence_threshold : float
            Minimum confidence for a detection to be included
            (default 0.25).

        Returns
        -------
        dict
            Standardized result dictionary.
        """
        # --- 1. Ensure model is loaded -----------------------------------
        try:
            self._ensure_model()
        except Exception as exc:
            logger.error("Model loading failed: %s", exc, exc_info=True)
            return _build_error_response(f"Model loading failed: {exc}")

        # --- 2. Resolve image source -------------------------------------
        try:
            if isinstance(image, (str, Path)):
                image_path = Path(image)
                if not image_path.exists():
                    return _build_error_response(
                        f"Image file not found: {image_path}"
                    )
                source = str(image_path)
            elif isinstance(image, bytes):
                from PIL import Image as PILImage

                pil_img = PILImage.open(io.BytesIO(image))
                pil_img.verify()  # verify integrity
                # Re-open after verify (verify closes the stream)
                pil_img = PILImage.open(io.BytesIO(image))
                source = pil_img
            else:
                return _build_error_response(
                    f"Unsupported image type: {type(image).__name__}. "
                    "Expected a file path (str/Path) or bytes."
                )
        except Exception as exc:
            logger.error("Image loading failed: %s", exc, exc_info=True)
            return _build_error_response(f"Invalid or corrupt image: {exc}")

        # --- 3. Run inference --------------------------------------------
        try:
            results = self._model(source, conf=confidence_threshold, verbose=False)
        except Exception as exc:
            logger.error("Inference failed: %s", exc, exc_info=True)
            return _build_error_response(f"Inference failed: {exc}")

        # --- 4. Parse results --------------------------------------------
        try:
            result = results[0]  # single image → first result
            boxes = result.boxes

            # Image dimensions from the original image shape
            orig_shape = result.orig_shape  # (height, width)
            img_height, img_width = int(orig_shape[0]), int(orig_shape[1])

            detections = []
            if boxes is not None and len(boxes) > 0:
                for box in boxes:
                    cls_id = int(box.cls[0].item())
                    conf = round(float(box.conf[0].item()), 4)
                    x1, y1, x2, y2 = box.xyxy[0].tolist()

                    detections.append(
                        {
                            "class": result.names[cls_id],
                            "confidence": conf,
                            "bbox": {
                                "x1": round(x1, 1),
                                "y1": round(y1, 1),
                                "x2": round(x2, 1),
                                "y2": round(y2, 1),
                            },
                        }
                    )

            return {
                "success": True,
                "model": "yolo26n",
                "model_type": "object_detection",
                "detections": detections,
                "image": {
                    "width": img_width,
                    "height": img_height,
                },
                "error": None,
            }

        except Exception as exc:
            logger.error("Result parsing failed: %s", exc, exc_info=True)
            return _build_error_response(f"Result parsing failed: {exc}")
