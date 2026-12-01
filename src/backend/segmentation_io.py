# src/backend/segmentation_io.py
# Shared marker-decode / overlay-encode helpers for every segmentation CLI
# script (segment_cli.py's Sobel+watershed baseline, higra_segment_cli.py,
# sam_segment_cli.py — docs/roadmap.md Fase C) so all three speak the same
# wire format and the frontend (RecolorFrame.tsx) doesn't need to know which
# backend produced a result. Marker PNG: green=FG(1), red=BG(2), everything
# else unmarked. Overlay PNG: ocean blue (#215C7E) RGBA, alpha=90 where
# selected, 0 elsewhere. Boundary overlays use their own colour/alpha/
# thickness (see BOUNDARY_RGB), and the Auto Segment tool additionally gets
# a packed label map (write_label_map).

import numpy as np
import imageio.v2 as imageio
from skimage import color

# This used to be ochre (#F9B907, "constructive-sun") — the design system's
# own rule ("ochre = active decision," docs/GIMMD_Design_System_Taller_
# Constructivo_v2.md) actually already carves out an exception for exactly
# this overlay ("the current segmentation selection on the canvas" was
# listed as one of the allowed uses), but live user feedback overrode that
# in practice: while dragging a marker stroke, this overlay is a live,
# exploratory PREVIEW — you are still deciding, often across several
# correction strokes, whether the boundary is right — not the decision
# itself. Painting it the same ochre as an actual committed action (Export,
# Create Layer, the selected tool) blurred that distinction. Ocean is one of
# the app's five pigments but otherwise unused for UI chrome, which is what
# makes it read as "the tool's answer," neither a pigment choice nor a
# call to action.
SELECTION_RGB = (33, 92, 126)
OVERLAY_ALPHA = 90

# Region boundaries are NEUTRAL, not ochre. A seeded selection is one region
# the user asked for, so ochre is right there; a hierarchy cut draws every
# boundary in the painting at once, and in ochre that turned the whole canvas
# into a yellow mesh — the algorithm ending up visually louder than the work
# it is analysing, which is the exact inverse of the hierarchy this app is
# for. The frontend now tints the hovered region and the picked region in
# ochre instead (RecolorFrame.tsx useRegionTint), so the pigment marks the
# user's attention and choice rather than the machine's output.
BOUNDARY_RGB = (216, 216, 216)
# Boundaries are hairlines, not fills, so they still need their own alpha AND
# a minimum thickness in *image* pixels: a 1px line is invisible once the
# browser scales a 1399x2000 painting down to fit the frame (~32% zoom, so
# each line covers a third of a device pixel). The thickening below is what
# actually buys the visibility, which is why this can now sit at ~45% instead
# of the near-opaque 215 it needed when it was carrying both jobs. See
# docs/findings.md.
BOUNDARY_ALPHA = 115
BOUNDARY_MIN_DEVICE_PX = 2


def load_grayscale(path):
    img = imageio.imread(path)
    if img.ndim == 3 and img.shape[2] >= 3:
        gray = color.rgb2gray(img[..., :3])  # float64 in [0,1], drops alpha if present
    else:
        gray = img.astype(np.float64)
        if gray.max() > 1.0:
            gray = gray / 255.0
    return gray, img


def load_markers(path, height, width):
    mk = imageio.imread(path)
    if mk.shape[0] != height or mk.shape[1] != width:
        raise ValueError(f"marker size {mk.shape[1]}x{mk.shape[0]} != image {width}x{height}")
    if mk.ndim == 3 and mk.shape[2] >= 3:
        r = mk[..., 0].astype(np.float32)
        g = mk[..., 1].astype(np.float32)
        b = mk[..., 2].astype(np.float32)
        a = mk[..., 3].astype(np.float32) if mk.shape[2] == 4 else np.full_like(r, 255.0)
    else:
        r = g = b = mk.astype(np.float32)
        a = np.full_like(r, 255.0)
    fg = (g > 150) & (a > 0) & (r < 50) & (b < 50)
    bg = (r > 150) & (a > 0) & (g < 50) & (b < 50)
    return fg, bg


# The whole outer ring of the image is used as the background prior, this
# many pixels deep. This replaces an earlier heuristic that seeded only four
# small corner patches and ran a minimax test to decide which of them were
# "really" separated from the click by a border. That test was calibrated on
# the synthetic fixtures in eval/fixtures (a corner inside the clicked region
# measured 1.0-1.5x the median edge weight, one across a real border 12-53x,
# so a 4x threshold sat comfortably between them). On actual paintings the two
# populations collapse into one band — every corner of both Torres-Garcia test
# images measures 2.0-5.9x — so the test either rejected all four corners (and
# fell back to a single 13x13 patch) or kept two, and a patch that small cannot
# anchor the background against the user's foreground disk either way. The
# result was ~99.95% of the canvas returned as "selected" for 18 of 20 test
# clicks. A full border is both simpler and strictly more informative: a
# painting's edge is background essentially always, and there is no threshold
# left to mis-calibrate. See docs/findings.md.
BORDER_SEED_WIDTH = 2


def add_border_background(bg, fg):
    """Returns a copy of `bg` with the image's outer border also marked
    background, on top of whatever the user explicitly painted.

    This is the prior that makes a single left click enough: both Higra and
    SAM do markedly better given a clear background hint, and the frame of a
    photographed painting qualifies. Pixels the user explicitly marked FG are
    never overwritten — so deliberately selecting something that runs off the
    edge of the canvas still works, as long as the stroke reaches the border.
    """
    h, w = bg.shape
    bg = bg.copy()
    d = max(1, min(BORDER_SEED_WIDTH, h // 2, w // 2))

    border = np.zeros((h, w), dtype=bool)
    border[:d, :] = True
    border[-d:, :] = True
    border[:, :d] = True
    border[:, -d:] = True
    bg |= border & ~fg
    return bg


# In this corpus the black armature is both everywhere and never the thing
# being recolored, and it is thin relative to a comfortable brush: at the app's
# default radius of 16 the marker disk is 32 image pixels across, wider than the
# clearance between a line and the middle of some of the smaller compartments.
# A stroke that clips a line seeds the LINE as foreground, and since the line is
# one connected structure spanning the whole canvas, the selection grows to the
# whole compartment instead of the section actually clicked. Measured on the
# 1953 fish, whose body is divided into sections by exactly such lines: clicking
# a section but grazing its edge returned 5.64% of the canvas (the entire fish
# compartment); dropping the dark pixels from that same seed returns 0.34% (the
# section). See docs/findings.md.
ARMATURE_MAX_GRAY = 0.30
# ...but only when the stroke is mostly OFF the line. A stroke that is
# predominantly dark means the user is pointing at the armature itself and wants
# it selected, so it is left alone.
ARMATURE_SEED_MIN_LIGHT = 0.5


def drop_armature_from_seed(fg, gray):
    """Returns `fg` with near-black (armature) pixels removed, unless the seed
    is mostly armature to begin with — in which case the user means the line."""
    if not fg.any():
        return fg
    light = fg & (gray > ARMATURE_MAX_GRAY)
    if light.sum() >= ARMATURE_SEED_MIN_LIGHT * fg.sum():
        return light
    return fg


# --- Drawn lines: detection, and using them as boundaries -------------------
#
# Two defects in the Select tool, both reproduced with this backend on the
# sun of "Cidade construtiva" (1942), both caused by the watershed not knowing
# what a drawn line is:
#
#   1. A green click on the sun's face selects the face AND every black mark
#      inside it — eyes, nose, mouth, brow (100% of those pixels). The only
#      background seeds are at the canvas border, far away, so everything
#      inside the face floods from the one green seed.
#   2. A red click on the mouth to take it back out removes the mouth plus
#      8,759 px of good face — 8,092 of them OUTSIDE the red disk. The default
#      32 px brush is wider than the 6 px mouth, so the disk seeds light face
#      pixels as background; with a green and a red seed on the same flat
#      surface, the watershed splits the face between them along an arbitrary
#      line. IoU against the face drops from 0.55 to 0.20.
#
# ARMATURE_MAX_GRAY above was the first answer to this family of problems,
# and it does not survive the whole corpus: the lines on the right half of
# that painting are grey-brown, not black, and one global darkness threshold
# either misses them or swallows dark paint along with them. A person sees a
# line by LOCAL contrast — a thin structure darker than both its sides — which
# is exactly what a Hessian ridge filter measures (Sato et al., 1998, "Three-
# dimensional multi-scale line filter for segmentation and visualization of
# curvilinear structures in medical images"). So: TOPOLOGY from the ridge
# response (which lines exist, which gaps to seal — hysteresis extends a
# strong line through its weak stretches, which is what closes the sun's
# ring), THICKNESS from where the paint is actually dark, since the ridge
# filter draws lines fatter than they are. The parameters were chosen by
# sweeping five hysteresis pairs over the whole painting and checking the
# partition against what an observer points at; see
# docs/TCC/experimentos/linhas.py and RESULTADOS-CLIQUE.md.
LINE_SIGMAS = (1.5, 2.5, 3.5)   # px, at ~1200 px wide: covers 3-10 px lines
LINE_HYST_LOW = 0.03
LINE_HYST_HIGH = 0.08
LINE_PAINT_MAX_LSTAR = 38.0     # a ridge pixel only thickens the line if this dark
LINE_MIN_AREA = 12              # enclosed specks smaller than this become line


def _gray_to_lstar(gray):
    """CIE L* (0-100) of an sRGB-encoded grey in [0, 1]. Written out rather
    than going through skimage.color.rgb2lab so it works on the 2-D grey the
    CLIs already hold, with no round trip through a 3-channel copy."""
    g = np.clip(gray, 0.0, 1.0)
    y = np.where(g <= 0.04045, g / 12.92, ((g + 0.055) / 1.055) ** 2.4)
    d = 6.0 / 29.0
    f = np.where(y > d ** 3, np.cbrt(y), y / (3 * d * d) + 4.0 / 29.0)
    return 116.0 * f - 16.0


def detect_lines(gray):
    """Boolean mask of the drawn lines. `gray` is float in [0, 1]."""
    from scipy import ndimage
    from skimage.filters import sato, apply_hysteresis_threshold, gaussian
    from skimage.morphology import skeletonize

    ridge = sato(gray, sigmas=list(LINE_SIGMAS), black_ridges=True)
    crest = apply_hysteresis_threshold(ridge, LINE_HYST_LOW, LINE_HYST_HIGH)
    dark = _gray_to_lstar(gaussian(gray, sigma=1.0)) < LINE_PAINT_MAX_LSTAR
    # The skeleton guarantees every sealed gap stays sealed at a minimum width
    # (a cross-shaped dilation, so a diagonal one-pixel skeleton still blocks
    # a 4-connected flood); the dark part of the crest gives the real width.
    spine = ndimage.binary_dilation(skeletonize(crest),
                                    structure=ndimage.generate_binary_structure(2, 1))
    lines = spine | (crest & dark)

    # Enclosed specks (letters' counters, a speck of texture ringed by a
    # stroke) are not areas anyone would click on.
    areas, n = ndimage.label(~lines)
    sizes = np.bincount(areas.ravel())
    tiny = np.zeros(len(sizes), dtype=bool)
    tiny[1:] = sizes[1:] < LINE_MIN_AREA
    return lines | tiny[areas]


def detect_lines_cached(gray, image_path):
    """detect_lines, cached beside the image it was computed from.

    The Higra CLI is a fresh subprocess per request, and the ridge filter is
    the expensive part (~1 s at 1.2 MP, several seconds on an 8 MP scan), yet
    the image never changes between two strokes on it. Keyed on size and
    mtime, so replacing the file invalidates the cache."""
    import os

    cache = image_path + ".lines.npz"
    stamp = np.array([os.path.getsize(image_path), os.path.getmtime(image_path)])
    try:
        with np.load(cache) as z:
            if z["lines"].shape == gray.shape and np.array_equal(z["stamp"], stamp):
                return z["lines"]
    except (OSError, KeyError, ValueError):
        pass
    lines = detect_lines(gray)
    try:
        np.savez_compressed(cache, lines=lines, stamp=stamp)
    except OSError:
        pass  # a read-only temp dir just means no cache, not a failure
    return lines


# Lines are only a barrier worth obeying when they actually ENCLOSE areas.
# On a figurative work with loose, broken brushwork (Dos hombres,
# Pizzicagnolo, the 1930 Pintura constructiva) the ridge filter still fires
# on ~21% of the canvas, but the strokes never close: the largest
# "compartment" covers 46-64% of the painting. Treating that as an area made
# every SAM2 click snap to half the canvas (IoU 0.04 against the area meant,
# docs/TCC/experimentos/ia/) and fenced the Higra watershed with walls that
# go nowhere. Measured largest compartment: 3.0% / 11.1% on the two works
# with a real armature, 45.7% / 45.9% / 64.1% on the three without -- 25%
# sits well clear of both.
ENCLOSED_MAX_AREA_FRACTION = 0.25


def lines_enclose_areas(lines):
    from scipy import ndimage

    areas, n = ndimage.label(~lines)
    if n == 0:
        return False
    largest = np.bincount(areas.ravel())[1:].max()
    return largest / lines.size < ENCLOSED_MAX_AREA_FRACTION


def enclosing_lines_cached(gray, image_path):
    """detect_lines_cached, or None when the lines don't enclose anything --
    so every consumer falls back to its line-blind behaviour on works
    without an armature instead of snapping to a bogus compartment.
    RECOLOR_LINES_ALWAYS=1 restores the old always-obey behaviour, for
    comparison runs (docs/TCC/experimentos/playwright/dirigir_app.cjs)."""
    import os

    lines = detect_lines_cached(gray, image_path)
    if os.environ.get("RECOLOR_LINES_ALWAYS") == "1":
        return lines
    return lines if lines_enclose_areas(lines) else None


# Fraction of a stroke's core that must sit on a line for the stroke to count
# as "pointing at the line".
STROKE_ON_LINE_FRACTION = 0.5


def trim_strokes_to_target(marker, lines):
    """Keeps, from each stroke, only the pixels of the kind the stroke points
    at. Returns (trimmed_marker, fraction_of_strokes_on_lines).

    The marker a stroke leaves is a disk or a swept disk, but what the user
    MEANS is the thing under its middle. When that thing is thinner than the
    brush — a 6 px mouth under a 32 px brush — the disk's rim lies on
    something else, and seeding the rim is what split the sun's face in two
    (defect 2 above). The middle of a stroke is where its distance transform
    peaks: the centre of a click, the spine of a drag. If that core is mostly
    on a line, the stroke keeps only its line pixels; otherwise only its
    paint pixels.

    And only the paint (or line) CONTIGUOUS with the core: a disk centred in a
    small area overhangs the surrounding line into the neighbouring area, and
    those far-side pixels are paint too. Kept, they seeded the neighbour —
    one click on a 466 px compartment returned 6,614 px, the compartment plus
    everything its brush grazed across the line. A stroke whose kept part
    would be empty is left whole rather than silently erased."""
    from scipy import ndimage

    if not marker.any():
        return marker, 0.0
    labels, n = ndimage.label(marker, structure=np.ones((3, 3), dtype=bool))
    out = np.zeros_like(marker)
    on_line = 0
    for k, sl in enumerate(ndimage.find_objects(labels), start=1):
        stroke = labels[sl] == k
        depth = ndimage.distance_transform_edt(stroke)
        core = stroke & (depth >= 0.7 * depth.max())
        points_at_line = lines[sl][core].mean() >= STROKE_ON_LINE_FRACTION
        on_line += int(points_at_line)
        same_kind = stroke & (lines[sl] if points_at_line else ~lines[sl])
        pieces, _ = ndimage.label(same_kind)
        pointed = np.unique(pieces[core & same_kind])
        keep = np.isin(pieces, pointed[pointed > 0])
        out[sl] |= keep if keep.any() else stroke
    return out, on_line / n


def largest_connected_component(region, fg):
    """Keeps only the parts of `region` that the user's own FG marks touch.

    A seeded watershed labels by minimax distance, not by adjacency, so it
    happily returns pixels on the far side of the canvas: clicking the clock
    in the 1931 painting also brought back the gable of the house two
    compartments away. For recoloring, a selection the user cannot see the
    whole of is worse than a smaller one, so drop the components no marker
    landed in. If the marks somehow touch nothing (empty region), the region
    is returned unchanged rather than emptied.
    """
    from skimage import measure

    if not region.any() or not fg.any():
        return region
    labels = measure.label(region, connectivity=2)
    keep = np.unique(labels[fg & region])
    keep = keep[keep > 0]
    if keep.size == 0:
        return region
    return np.isin(labels, keep)


def write_region_overlay(path, region_mask, alpha=OVERLAY_ALPHA, rgb=SELECTION_RGB):
    h, w = region_mask.shape
    overlay = np.zeros((h, w, 4), dtype=np.uint8)
    overlay[..., 0] = rgb[0]
    overlay[..., 1] = rgb[1]
    overlay[..., 2] = rgb[2]
    overlay[..., 3] = (region_mask.astype(np.uint8) * alpha)
    imageio.imwrite(path, overlay)


def write_multi_region_overlay(path, masks):
    """Packs up to 3 independent boolean masks (SAM's ranked candidates) into
    one lossless RGB PNG — mask 0 in the red channel, mask 1 in green, mask 2
    in blue, each 255 where selected and 0 elsewhere. Alpha is left at 255
    throughout: unlike write_region_overlay this file is never drawn directly
    as a tinted layer, only decoded back into separate boolean arrays (see
    decodeMultiMask in utils/imageIO.ts), so there is nothing for a
    transparent background to do here.

    Three-mask cap matches sam_segment_cli.MAX_CANDIDATES — SAM itself only
    ever proposes 3.
    """
    if not masks:
        raise ValueError("write_multi_region_overlay needs at least one mask")
    h, w = masks[0].shape
    packed = np.zeros((h, w, 4), dtype=np.uint8)
    for i, mask in enumerate(masks[:3]):
        packed[..., i] = mask.astype(np.uint8) * 255
    packed[..., 3] = 255
    imageio.imwrite(path, packed)


def smooth_label_boundaries(label_map, sigma):
    """Each pixel goes to the piece that dominates its neighbourhood (a
    Gaussian-weighted vote), so a cut through the canvas texture stops being
    a staircase and the thin spurs a watershed leaves along a dark stroke
    (the strip climbing the wall above the SALE E TABACCHI sign) fold back
    into their neighbour. Strong, straight borders keep their place: both
    sides vote equally there.

    Measured in docs/TCC/experimentos/auto_segment_qualidade.py (E23).
    Cost is kept O(pieces x piece size) by voting inside each piece's own
    bounding box plus a margin, not over the whole image per piece."""
    from scipy import ndimage

    if not sigma or sigma <= 0:
        return label_map
    h, w = label_map.shape
    margin = int(np.ceil(3 * sigma)) + 1
    best = np.full((h, w), -1.0, dtype=np.float32)
    out = label_map.copy()
    for idx, sl in enumerate(ndimage.find_objects(label_map + 1)):
        if sl is None:
            continue
        y0, y1 = max(0, sl[0].start - margin), min(h, sl[0].stop + margin)
        x0, x1 = max(0, sl[1].start - margin), min(w, sl[1].stop + margin)
        crop = label_map[y0:y1, x0:x1] == idx
        vote = ndimage.gaussian_filter(crop.astype(np.float32), sigma, mode="nearest")
        b = best[y0:y1, x0:x1]
        wins = vote > b
        b[wins] = vote[wins]
        out[y0:y1, x0:x1][wins] = idx
    _, remapped = np.unique(out, return_inverse=True)
    return remapped.reshape(h, w)


def write_boundary_overlay(path, label_map):
    # A pixel is a boundary pixel if its right or bottom neighbor carries a
    # different label — cheap 4-neighbor edge detection on the label map,
    # good enough for a live "show me the hierarchy structure" preview
    # (not a publication-quality boundary extraction).
    h, w = label_map.shape
    boundary = np.zeros((h, w), dtype=bool)
    boundary[:, :-1] |= label_map[:, :-1] != label_map[:, 1:]
    boundary[:-1, :] |= label_map[:-1, :] != label_map[1:, :]

    # Thicken so the line survives being scaled down to fit the frame. The
    # image is what gets scaled, so the thickness has to be expressed in image
    # pixels: on a 2000px-tall painting shown at ~32%, 1px of line is a third
    # of a device pixel.
    #
    # maximum_filter, not binary_dilation with a disk: it is separable, so it
    # costs O(n) per axis instead of O(r^2) per pixel. On a 1399x2000 painting
    # the disk version added ~25s to an ~11s call; this is under a second, and a
    # square kernel is indistinguishable on a preview of region boundaries.
    from scipy import ndimage

    scale = max(h, w) / 640.0  # 640 ~ the height a fitted image occupies on screen
    size = int(max(1, round(BOUNDARY_MIN_DEVICE_PX * scale)))
    if size > 1:
        boundary = ndimage.maximum_filter(boundary, size=size, mode="constant")
    write_region_overlay(path, boundary, alpha=BOUNDARY_ALPHA, rgb=BOUNDARY_RGB)


def write_label_map(path, label_map):
    """Writes a label map as a lossless RGB PNG, one label id packed into the
    three channels (id = r<<16 | g<<8 | b).

    This is what lets the Auto Segment tool answer a click without another
    round trip to Python: the renderer keeps the decoded map and turns
    "the label under the cursor" into a selection mask locally. Caps at
    2^24 labels, which is far more than any usable hierarchy cut.
    """
    ids = label_map.astype(np.uint32)
    h, w = ids.shape
    rgb = np.zeros((h, w, 3), dtype=np.uint8)
    rgb[..., 0] = (ids >> 16) & 0xFF
    rgb[..., 1] = (ids >> 8) & 0xFF
    rgb[..., 2] = ids & 0xFF
    imageio.imwrite(path, rgb)
