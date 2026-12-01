# src/backend/eval/iou.py
# Intersection-over-Union between two boolean masks — the metric
# run_evaluation.py tracks per click, matching the interactive-segmentation
# methodology docs/research-context.md already cites (Rauber/Falcão/Spina/
# de Rezende 2013).

import numpy as np


def iou(mask_a, mask_b):
    a = np.asarray(mask_a, dtype=bool)
    b = np.asarray(mask_b, dtype=bool)
    union = np.logical_or(a, b).sum()
    if union == 0:
        return 1.0  # both empty — trivially identical, avoids a 0/0 NaN
    intersection = np.logical_and(a, b).sum()
    return float(intersection) / float(union)
