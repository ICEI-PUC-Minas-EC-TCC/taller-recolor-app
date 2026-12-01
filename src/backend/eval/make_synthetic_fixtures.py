# src/backend/eval/make_synthetic_fixtures.py
# Generates a handful of synthetic (image, ground-truth) pairs so
# run_evaluation.py can be exercised end-to-end without a real image
# dataset — this is what proves the harness mechanism actually works.
# Swap in real Torres-García reproductions + hand-painted ground truth
# before trusting the resulting numbers for the thesis — see eval/README.md.
#
# Usage: python make_synthetic_fixtures.py

import os

import imageio.v2 as imageio
import numpy as np

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")


def make_case(rng, size, kind):
    h, w = size
    # Deliberately low-contrast + noisy — a trivially high-contrast blob
    # would get solved perfectly on the very first click by both methods,
    # which proves nothing about the harness's ability to *differentiate*
    # method quality over a click sequence.
    img = rng.normal(165, 22, (h, w, 3)).clip(0, 255).astype(np.uint8)
    yy, xx = np.ogrid[:h, :w]
    cy, cx = h // 2, w // 2

    if kind == "circle":
        r = min(h, w) // 4
        gt = (yy - cy) ** 2 + (xx - cx) ** 2 <= r ** 2
    elif kind == "ellipse":
        ry, rx = h // 3, w // 5
        gt = ((yy - cy) / ry) ** 2 + ((xx - cx) / rx) ** 2 <= 1
    elif kind == "rect":
        rh, rw = h // 3, w // 4
        gt = np.zeros((h, w), dtype=bool)
        gt[cy - rh:cy + rh, cx - rw:cx + rw] = True
    else:
        raise ValueError(f"unknown kind: {kind}")

    fg_color = rng.normal(120, 22, 3).clip(0, 255)
    noise = rng.normal(0, 22, (h, w, 3))
    fg_pixels = np.clip(fg_color + noise, 0, 255).astype(np.uint8)
    img[gt] = fg_pixels[gt]
    return img, gt


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    rng = np.random.default_rng(0)  # fixed seed — fixtures are reproducible
    cases = [
        ("circle_01", (120, 120), "circle"),
        ("ellipse_01", (100, 140), "ellipse"),
        ("rect_01", (110, 110), "rect"),
    ]
    for name, size, kind in cases:
        img, gt = make_case(rng, size, kind)
        imageio.imwrite(os.path.join(OUT_DIR, f"{name}.png"), img)
        imageio.imwrite(os.path.join(OUT_DIR, f"{name}_gt.png"), gt.astype(np.uint8) * 255)
        print(f"wrote {name}.png / {name}_gt.png ({size[1]}x{size[0]}, {kind})")


if __name__ == "__main__":
    main()
