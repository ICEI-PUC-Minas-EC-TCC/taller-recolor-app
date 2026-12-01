# src/backend/segment_cli.py
# CLI segmentation (no server), invoked by electron.cjs via execFile. Usage:
#   python segment_cli.py <input_path> <marker_path> <output_path>
# Reads: input image (RGB or gray), marker RGBA where green=FG(1), red=BG(2).
# Does Sobel + watershed as a fast baseline. Writes a semi-transparent overlay
# mask the same size as input (object = constructive-sun yellow, alpha 90 —
# matches the GIMMD design system's selection tint, see docs/findings.md).
# Keep this signature when you swap the core with HIGRA later.

import sys
import os
import numpy as np
import imageio.v2 as imageio
from skimage import color, filters, morphology, segmentation

def log(msg):
    print(msg, flush=True)

def main():
    if len(sys.argv) != 4:
        print("Usage: python segment.py <input> <marker> <output>", file=sys.stderr)
        sys.exit(2)

    inp, mark, outp = sys.argv[1], sys.argv[2], sys.argv[3]

    # Load input
    img = imageio.imread(inp)
    if img.ndim == 3 and img.shape[2] >= 3:
        gray = color.rgb2gray(img[..., :3])  # float in [0,1]; drop alpha if present
    else:
        gray = img.astype(np.float32)
        if gray.max() > 1.0:
            gray = gray / 255.0

    H, W = gray.shape
    log(f"[seg] Input shape: {W}x{H}")

    # Load marker (same size)
    mk = imageio.imread(mark)  # RGBA or RGB
    if mk.shape[0] != H or mk.shape[1] != W:
        log(f"[seg] ERROR: marker size {mk.shape[1]}x{mk.shape[0]} != image {W}x{H}")
        sys.exit(3)

    # Decode markers: FG=green, BG=red
    if mk.ndim == 3 and mk.shape[2] >= 3:
        R = mk[...,0].astype(np.float32)
        G = mk[...,1].astype(np.float32)
        B = mk[...,2].astype(np.float32)
        A = mk[...,3].astype(np.float32) if mk.shape[2] == 4 else np.full_like(R, 255.0)
    else:
        R = G = B = mk.astype(np.float32)
        A = np.full_like(R, 255.0)

    fg = (G > 150) & (A > 0) & (R < 50) & (B < 50)
    bg = (R > 150) & (A > 0) & (G < 50) & (B < 50)

    # If no bg, seed corners as bg
    if not np.any(bg):
        bg[0,0] = True
        bg[0,-1] = True
        bg[-1,0] = True
        bg[-1,-1] = True

    # Build marker image for watershed: 1=FG, 2=BG
    markers = np.zeros((H, W), dtype=np.int32)
    markers[fg] = 1
    markers[bg] = 2

    # Gradient + watershed
    grad = filters.sobel(gray)
    labels = segmentation.watershed(grad, markers)

    # Region = connected to the first FG pixel (or none)
    ys, xs = np.where(fg)
    if len(xs) == 0:
        region = (labels == 2)  # fallback: bg
    else:
        y0, x0 = int(ys[0]), int(xs[0])
        lab = labels[y0, x0]
        region = (labels == lab)

    # Overlay in the GIMMD selection tint (constructive-sun #F9B907), alpha 90
    overlay = np.zeros((H, W, 4), dtype=np.uint8)
    overlay[...,0] = 249
    overlay[...,1] = 185
    overlay[...,2] = 7
    overlay[...,3] = (region * 90).astype(np.uint8)

    imageio.imwrite(outp, overlay)
    log("[seg] Wrote overlay OK")

if __name__ == "__main__":
    main()
