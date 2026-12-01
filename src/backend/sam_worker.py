# src/backend/sam_worker.py
# Persistent SAM2 worker — loads the model ONCE and answers many requests
# over stdin/stdout, instead of sam_segment_cli.py's one-shot-per-
# subprocess approach. Direct timing showed a cold `sam_segment_cli.py`
# call takes ~26s, almost all of it torch/transformers import + model
# instantiation + weight loading — not inference (~2s, per the eval
# harness, which already loads once and reuses). electron.cjs spawns this
# once, lazily, on first SAM use, and keeps it alive for the rest of the
# app session so every call after the first is fast.
#
# Protocol: one JSON object per line on stdin —
#   {"id": "...", "input": "<path>", "marker": "<path>", "output": "<path>", "multi": false}
# One JSON object per line back on stdout —
#   {"ready": true}                        (once, after model load finishes)
#   {"id": "...", "ok": true}               (success, "multi" omitted/false — output path was written)
#   {"id": "...", "ok": true, "scores": [0.73, 0.65, 0.54]}
#                                           (success, "multi": true — output path holds a
#                                            packed multi-mask PNG, see
#                                            segmentation_io.write_multi_region_overlay;
#                                            scores are already sorted descending, same
#                                            order as the R/G/B channels)
#   {"id": "...", "ok": false, "error": "..."}
# "multi" defaults to false so an older caller (or a request that never sets
# the field) keeps getting the original single-mask behaviour untouched.
#
# Two later additions, both optional:
#   {"id": "...", "warm": true[, "input": "<path>"]}
#       loads nothing more than the model (already loaded by the time any
#       request is read) and, given an input, encodes that image ahead of the
#       first click; answers {"id": "...", "ok": true}. Sent when the user
#       switches the Select tool to SAM2, so the ~20 s model load and the
#       first encoding happen while they are still aiming, not after.
#   "choice": <int> on a segmentation request — the index, in the previous
#       answer's ranked candidates, of the one the user kept. Its mask is fed
#       back to SAM as the prompt for this correction (sam_segment_cli.
#       ImageSession). Omitted means the top-ranked one.
# Anything logged goes to stderr, never stdout — stdout is the protocol
# channel only.

import json
import sys

import numpy as np

import os

import sam_segment_cli
from segmentation_io import (
    load_grayscale, load_markers, write_region_overlay, write_multi_region_overlay,
    enclosing_lines_cached,
)

# RECOLOR_SAM_V2=0 restores the original per-call prompting (random points,
# border background, no cache, no refinement), for comparing the two.
USE_SESSIONS = os.environ.get("RECOLOR_SAM_V2", "1") != "0"
# Encoded images kept in memory. One is the working case; two covers
# switching back and forth between a painting and its reference.
MAX_SESSIONS = 2


def log(msg):
    print(msg, file=sys.stderr, flush=True)


class Sessions:
    """ImageSession per input image, keyed on path + size + mtime so a
    replaced file is re-encoded. Oldest evicted first."""

    def __init__(self, model, processor):
        self.model, self.processor = model, processor
        self._by_key = {}

    def get(self, path):
        stat = os.stat(path)
        key = (path, stat.st_size, stat.st_mtime)
        if key not in self._by_key:
            gray, raw = load_grayscale(path)
            lines = enclosing_lines_cached(gray, path)
            self._by_key[key] = (gray.shape, sam_segment_cli.ImageSession(
                self.model, self.processor, raw, lines))
            while len(self._by_key) > MAX_SESSIONS:
                self._by_key.pop(next(iter(self._by_key)))
        return self._by_key[key]


def main():
    log("[sam_worker] loading model...")
    model, processor = sam_segment_cli.load_model()
    sessions = Sessions(model, processor) if USE_SESSIONS else None
    print(json.dumps({"ready": True}), flush=True)
    log("[sam_worker] ready, waiting for requests")

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = None
        try:
            req = json.loads(line)
            if req.get("warm"):
                if sessions is not None and req.get("input"):
                    sessions.get(req["input"])
                print(json.dumps({"id": req.get("id"), "ok": True}), flush=True)
                continue
            if sessions is not None:
                shape, session = sessions.get(req["input"])
                fg, bg = load_markers(req["marker"], *shape)
                masks, scores = session.segment(fg, bg, req.get("choice") or 0)
                if not masks:
                    masks, scores = [np.zeros_like(fg)], [0.0]
                if req.get("multi"):
                    write_multi_region_overlay(req["output"], masks)
                    print(json.dumps({"id": req.get("id"), "ok": True, "scores": scores}), flush=True)
                else:
                    write_region_overlay(req["output"], masks[0])
                    print(json.dumps({"id": req.get("id"), "ok": True}), flush=True)
                continue
            gray, raw = load_grayscale(req["input"])
            fg, bg = load_markers(req["marker"], *gray.shape)
            if req.get("multi"):
                masks, scores = sam_segment_cli.segment_seeded_multi(raw, fg, bg, model, processor)
                if not masks:
                    # No FG marker yet — mirror segment_seeded's all-False
                    # convention with a single empty candidate rather than
                    # writing a 0-channel PNG write_multi_region_overlay
                    # would reject.
                    masks, scores = [np.zeros_like(fg)], [0.0]
                write_multi_region_overlay(req["output"], masks)
                print(json.dumps({"id": req.get("id"), "ok": True, "scores": scores}), flush=True)
            else:
                region = sam_segment_cli.segment_seeded(raw, fg, bg, model, processor)
                write_region_overlay(req["output"], region)
                print(json.dumps({"id": req.get("id"), "ok": True}), flush=True)
        except Exception as exc:
            log(f"[sam_worker] request failed: {exc}")
            print(json.dumps({"id": req.get("id") if isinstance(req, dict) else None, "ok": False, "error": str(exc)}), flush=True)


if __name__ == "__main__":
    main()
