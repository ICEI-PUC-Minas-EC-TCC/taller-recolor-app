# src/backend/eval/click_simulation.py
# Simulates a user refining a segmentation by clicking, so
# run_evaluation.py doesn't need an actual person driving the app for every
# data point: each new click is placed at the center of the largest
# wrongly-labeled connected region — the standard "robot user" strategy
# used to benchmark interactive segmentation methods by clicks-to-quality
# (e.g. DeepGrow-style evaluations) — labeled FG or BG depending on which
# way that region is wrong. Fully deterministic (no randomness), so a run
# is exactly reproducible.

import numpy as np
from scipy import ndimage


def initial_clicks(gt_mask):
    """First FG click at the ground-truth region's centroid, first BG click
    at the image corner farthest from it — mirrors how a real user would
    start (click the object, then a clearly-background spot)."""
    h, w = gt_mask.shape
    ys, xs = np.nonzero(gt_mask)
    fg_y, fg_x = int(round(ys.mean())), int(round(xs.mean()))

    corners = [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]
    bg_y, bg_x = max(corners, key=lambda c: (c[0] - fg_y) ** 2 + (c[1] - fg_x) ** 2)

    return (fg_y, fg_x), (bg_y, bg_x)


def next_correction_click(prediction, gt_mask):
    """Center of the largest connected error region, or None once
    prediction already matches gt_mask exactly. Returns ((y, x), is_fg)."""
    error = prediction != gt_mask
    if not np.any(error):
        return None
    labeled, n = ndimage.label(error)
    sizes = ndimage.sum(error, labeled, index=range(1, n + 1))
    largest = int(np.argmax(sizes)) + 1
    ys, xs = np.nonzero(labeled == largest)
    y, x = int(round(ys.mean())), int(round(xs.mean()))
    is_fg = bool(gt_mask[y, x])  # ground truth says this spot should be FG
    return (y, x), is_fg
