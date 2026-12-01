# src/backend/eval/run_evaluation.py
# The clicks-vs-IoU evaluation harness — docs/roadmap.md Fase C item 11,
# the deliverable that turns "we integrated Higra and SAM" into an actual
# thesis result: for each test image, simulate an increasing number of
# corrective clicks (click_simulation.py) and record IoU against a
# ground-truth mask after each one, for both backends. Same clicks-to-
# quality framing as the interactive-segmentation paper already cited in
# docs/research-context.md (Rauber/Falcão/Spina/de Rezende 2013).
#
# Usage:
#   python run_evaluation.py <fixtures_dir> [--max-clicks N] [--methods higra,sam] [--out results.csv]
#
# fixtures_dir must contain pairs "<name>.png" (image) + "<name>_gt.png"
# (binary ground-truth mask, non-zero = object). make_synthetic_fixtures.py
# generates a small set of these so the harness can be exercised end-to-end
# without a real image dataset — see eval/README.md before trusting the
# resulting numbers for the thesis.

import argparse
import csv
import glob
import os
import sys
import time

import imageio.v2 as imageio
import numpy as np
from skimage import color

# iou.py/click_simulation.py sit next to this file (script dir is already on
# sys.path[0]); higra_segment_cli.py/sam_segment_cli.py sit one level up.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from click_simulation import initial_clicks, next_correction_click  # noqa: E402
from iou import iou  # noqa: E402
import higra_segment_cli  # noqa: E402


def load_gt(path):
    gt = imageio.imread(path)
    if gt.ndim == 3:
        gt = gt[..., 0]
    return gt > 127


def build_marker_masks(shape, fg_clicks, bg_clicks, radius=2):
    """Simulated clicks are single points; segment_seeded() expects small
    marked *regions* (same as a real brush stroke), so each click gets
    stamped as a small disk-ish square of the given radius."""
    fg = np.zeros(shape, dtype=bool)
    bg = np.zeros(shape, dtype=bool)
    h, w = shape
    for (y, x) in fg_clicks:
        fg[max(0, y - radius):min(h, y + radius + 1), max(0, x - radius):min(w, x + radius + 1)] = True
    for (y, x) in bg_clicks:
        bg[max(0, y - radius):min(h, y + radius + 1), max(0, x - radius):min(w, x + radius + 1)] = True
    return fg, bg


def evaluate_case(name, image_path, gt_path, methods, max_clicks, sam_segment=None):
    raw = imageio.imread(image_path)
    gray = color.rgb2gray(raw[..., :3])
    gt = load_gt(gt_path)
    fg0, bg0 = initial_clicks(gt)

    rows = []
    for method in methods:
        clicks_fg, clicks_bg = [fg0], [bg0]
        prediction = np.zeros_like(gt)
        for click_count in range(1, max_clicks + 1):
            fg_mask, bg_mask = build_marker_masks(gt.shape, clicks_fg, clicks_bg)
            t0 = time.time()
            try:
                if method == "higra":
                    prediction = higra_segment_cli.segment_seeded(gray, fg_mask, bg_mask)
                elif method == "sam":
                    prediction = sam_segment(raw, fg_mask, bg_mask)
                else:
                    raise ValueError(f"unknown method {method}")
            except Exception as exc:
                rows.append({"image": name, "method": method, "clicks": click_count, "iou": "", "seconds": "", "error": str(exc)})
                break
            elapsed = time.time() - t0
            score = iou(prediction, gt)
            rows.append({"image": name, "method": method, "clicks": click_count, "iou": f"{score:.4f}", "seconds": f"{elapsed:.2f}", "error": ""})

            nxt = next_correction_click(prediction, gt)
            if nxt is None:
                break  # perfect match — no more corrections needed
            (y, x), is_fg = nxt
            (clicks_fg if is_fg else clicks_bg).append((y, x))
    return rows


def discover_cases(fixtures_dir):
    cases = []
    for image_path in sorted(glob.glob(os.path.join(fixtures_dir, "*.png"))):
        if image_path.endswith("_gt.png"):
            continue
        name = os.path.splitext(os.path.basename(image_path))[0]
        gt_path = os.path.join(fixtures_dir, f"{name}_gt.png")
        if os.path.exists(gt_path):
            cases.append((name, image_path, gt_path))
    return cases


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixtures_dir")
    parser.add_argument("--max-clicks", type=int, default=6)
    parser.add_argument("--methods", default="higra,sam")
    parser.add_argument("--out", default="results.csv")
    args = parser.parse_args()

    methods = args.methods.split(",")
    cases = discover_cases(args.fixtures_dir)
    if not cases:
        print(f"No <name>.png/<name>_gt.png pairs found in {args.fixtures_dir}", file=sys.stderr)
        sys.exit(1)

    sam_segment = None
    if "sam" in methods:
        try:
            import sam_segment_cli
            model, processor = sam_segment_cli.load_model()
            sam_segment = lambda raw, fg, bg: sam_segment_cli.segment_seeded(raw, fg, bg, model, processor)  # noqa: E731
        except Exception as exc:
            print(f"[eval] SAM unavailable, skipping ({exc})", file=sys.stderr)
            methods = [m for m in methods if m != "sam"]

    all_rows = []
    for name, image_path, gt_path in cases:
        print(f"[eval] {name} ...")
        all_rows.extend(evaluate_case(name, image_path, gt_path, methods, args.max_clicks, sam_segment))

    with open(args.out, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["image", "method", "clicks", "iou", "seconds", "error"])
        writer.writeheader()
        writer.writerows(all_rows)

    print(f"[eval] wrote {len(all_rows)} rows to {args.out}")


if __name__ == "__main__":
    main()
