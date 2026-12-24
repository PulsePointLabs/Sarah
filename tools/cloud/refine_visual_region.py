"""Refine one user-selected region on one frame. No session files or labels leave the PC."""
import base64
import json
import sys

import modal

app = modal.App("sarah-cloud-analysis")
image = (modal.Image.debian_slim(python_version="3.12")
         .apt_install("libgl1", "libglib2.0-0")
         .pip_install("torch==2.8.0", "torchvision==0.23.0", "ultralytics==8.3.199")
         .run_commands("cd /root && python -c \"from ultralytics import SAM; SAM('sam2.1_t.pt')\""))


@app.function(image=image, gpu="L4", timeout=120, retries=0)
def refine(jpeg: bytes, bounds: list) -> dict:
    import cv2
    import numpy as np
    from ultralytics import SAM

    frame = cv2.imdecode(np.frombuffer(jpeg, np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Invalid frame")
    h, w = frame.shape[:2]
    x1, y1, x2, y2 = bounds
    box = [x1*w, y1*h, x2*w, y2*h]
    result = SAM("/root/sam2.1_t.pt")(frame, bboxes=[box], verbose=False)[0]
    if result.masks is None:
        return {"points": []}
    polygon = result.masks.xy[0].astype(np.float32)
    if len(polygon) < 3:
        return {"points": []}
    approx = cv2.approxPolyDP(polygon, max(1, cv2.arcLength(polygon, True)*.004), True).reshape(-1, 2)
    if not 3 <= len(approx) <= 250:
        return {"points": []}
    return {"points": [{"x": float(x/w), "y": float(y/h)} for x,y in approx], "model":"sam2.1_t"}


if __name__ == "__main__":
    request = json.load(sys.stdin)
    with app.run():
        result = refine.remote(base64.b64decode(request["jpeg"], validate=True), request["bounds"])
    print("SARAH_REGION="+json.dumps(result), flush=True)
