# src/backend/higra_worker.py
# Persistent Higra worker — the seeded-selection counterpart of sam_worker.py.
#
# The app used to answer every Select stroke by spawning
# `higra_segment_cli.py seeded` as a fresh process. Driving the real app with
# Playwright (docs/TCC/experimentos/playwright/) measured what that costs:
# ~4 s per stroke on a 1235x950 painting (24 s for the first), against ~0.5 s
# for the same segmentation called in-process. Almost all of the difference
# is paid again on every stroke although nothing it computes changes between
# two strokes on the same image: starting Python, importing higra/skimage/
# scipy, decoding the image, detecting its drawn lines, and building the
# pixel-adjacency graph with its edge weights. This worker pays for those once
# per image and keeps them.
#
# Protocol: identical to sam_worker.py, minus the multi-candidate fields —
#   stdin:  {"id": "...", "input": "<path>", "marker": "<path>", "output": "<path>"}
#           {"id": "...", "warm": true, "input": "<path>"}   (prepare an image ahead of the first stroke)
#           {"id": "...", "warm": true, "input": "<path>", "lines_out": "<path>"}
#               (the same, and also write the detected drawn lines there as a
#               mask PNG — the renderer uses it to say "this is a line" under
#               the cursor, since clicking one selects the drawing itself)
#   stdout: {"ready": true} once; then {"id": "...", "ok": true} or
#           {"id": "...", "ok": true, "lines": false} (lines_out asked, but
#           line detection is off: nothing was written) or
#           {"id": "...", "ok": false, "error": "..."}
# Logging goes to stderr only; stdout is the protocol channel.

import json
import os
import sys

import higra_segment_cli as higra
from segmentation_io import load_grayscale, load_markers, write_region_overlay, enclosing_lines_cached

# Images kept prepared in memory (grey + lines + graph). One is the working
# case; two covers a painting and its reference open side by side.
MAX_IMAGES = 2
USE_LINES = os.environ.get("RECOLOR_HIGRA_LINES", "1") != "0"


def log(msg):
    print(msg, file=sys.stderr, flush=True)


class PreparedImages:
    def __init__(self):
        self._by_key = {}

    def get(self, path):
        stat = os.stat(path)
        key = (path, stat.st_size, stat.st_mtime)
        if key not in self._by_key:
            gray, _ = load_grayscale(path)
            lines = enclosing_lines_cached(gray, path) if USE_LINES else None
            graph = higra.build_graph(gray)
            self._by_key[key] = (gray, lines, graph)
            while len(self._by_key) > MAX_IMAGES:
                self._by_key.pop(next(iter(self._by_key)))
        return self._by_key[key]


def main():
    images = PreparedImages()
    print(json.dumps({"ready": True}), flush=True)
    log("[higra_worker] ready")
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = None
        try:
            req = json.loads(line)
            gray, lines, graph = images.get(req["input"])
            if req.get("warm"):
                reply = {"id": req.get("id"), "ok": True}
                if req.get("lines_out"):
                    if lines is None:
                        reply["lines"] = False
                    else:
                        write_region_overlay(req["lines_out"], lines, alpha=255)
                        reply["lines"] = True
                print(json.dumps(reply), flush=True)
                continue
            fg, bg = load_markers(req["marker"], *gray.shape)
            region = higra.segment_seeded(gray, fg, bg, lines=lines, graph=graph)
            write_region_overlay(req["output"], region)
            print(json.dumps({"id": req.get("id"), "ok": True}), flush=True)
        except Exception as exc:
            log(f"[higra_worker] request failed: {exc}")
            print(json.dumps({"id": req.get("id") if isinstance(req, dict) else None,
                              "ok": False, "error": str(exc)}), flush=True)


if __name__ == "__main__":
    main()
