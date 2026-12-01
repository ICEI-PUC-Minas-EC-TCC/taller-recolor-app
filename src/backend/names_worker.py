# src/backend/names_worker.py
# Persistent worker for Auto Segment's "By names" mode (names_segment.py).
# Same reason as sam_worker.py: loading Grounding DINO + SAM2 costs ~20 s,
# a proposal ~5-15 s, so the models are loaded once and kept.
#
# Protocol: one JSON object per line on stdin --
#   {"id": "...", "input": "<path>", "names": ["horse", "wheel"],
#    "output": "<path>", "labels_out": "<path>"}
# writes the piece boundaries to `output` (segmentation_io.
# write_boundary_overlay) and the piece ids to `labels_out`
# (write_label_map) -- exactly what the hierarchy cut writes, so the
# renderer's hover/click/Create-layer path is the same for both. Answers
#   {"ready": true}                                    (once, models loaded)
#   {"id": "...", "ok": true, "pieces": 41, "found": {"horse": 1, "wheel": 4}}
#   {"id": "...", "ok": false, "error": "..."}
# `found` counts the boxes kept per name, so the UI can say which names the
# detector did not find. stdout is the protocol channel only.

import json
import sys

import names_segment
from segmentation_io import load_grayscale, write_boundary_overlay, write_label_map
from sam_segment_cli import to_rgb_uint8


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def main():
    log("[names_worker] loading models...")
    detector = names_segment.Detector()
    cutter = names_segment.BoxCutter()
    print(json.dumps({"ready": True}), flush=True)
    log("[names_worker] ready")
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = None
        try:
            req = json.loads(line)
            names = [n.strip() for n in req.get("names", []) if n and n.strip()]
            if not names:
                raise ValueError("no names given")
            gray, raw = load_grayscale(req["input"])
            rgb = to_rgb_uint8(raw)
            labels, boxes = names_segment.pieces_from_names(rgb, names, detector, cutter, gray=gray)
            write_boundary_overlay(req["output"], labels)
            write_label_map(req["labels_out"], labels)
            found = {n: 0 for n in names}
            for b in boxes:
                found[b["name"]] = found.get(b["name"], 0) + 1
            print(json.dumps({"id": req.get("id"), "ok": True,
                              "pieces": int(labels.max()) + 1, "found": found}), flush=True)
        except Exception as exc:
            log(f"[names_worker] request failed: {exc}")
            print(json.dumps({"id": req.get("id") if isinstance(req, dict) else None,
                              "ok": False, "error": str(exc)}), flush=True)


if __name__ == "__main__":
    main()
