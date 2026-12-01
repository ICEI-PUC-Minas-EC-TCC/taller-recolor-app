# src/backend/sam_segment_cli.py
# SAM2-based segmentation (docs/roadmap.md Fase C) — the second half of the
# Higra-vs-SAM comparison. Same CLI signature and marker/overlay wire format
# as higra_segment_cli.py's "seeded" mode:
#
#   python sam_segment_cli.py <input.png> <marker.png> <output.png>
#
# SAM only accepts point (not painted-region) prompts, so the FG/BG marker
# masks get subsampled into a handful of points each, deterministically
# (fixed RNG seed — the same marker always yields the same points), which
# matters for the clicks-vs-IoU evaluation harness in src/backend/eval/ to
# be reproducible.
#
# Model checkpoint defaults to the smallest SAM2.1 variant
# (facebook/sam2.1-hiera-tiny) — override with the RECOLOR_SAM_MODEL env var.
# First run downloads weights from the Hugging Face Hub (a few hundred MB);
# they are cached under ~/.cache/huggingface afterwards.
#
# Verified end-to-end on the two Torres-Garcia test paintings (2026-08-20):
# where the Higra backend was returning ~99.9% of the canvas for a single
# click, SAM returned 1.4-2.7% — the actual object. See docs/findings.md. An
# earlier note here said this path had never been exercised because the weight
# download could not be completed from the environment the file was written
# in; that is no longer the case.
#
# Runs on the GPU when torch can see one (resolve_device below). Note that a
# CUDA build of torch is necessary but NOT sufficient: transformers leaves the
# model on the CPU until it is explicitly moved, which is why this ran on the
# CPU even on a machine with a working GPU.

import os
import sys

import numpy as np

from segmentation_io import load_grayscale, load_markers, write_region_overlay, add_border_background

DEFAULT_MODEL = "facebook/sam2.1-hiera-tiny"
MAX_POINTS_PER_LABEL = 5


def resolve_device():
    """Where the model runs. Installing a CUDA build of torch is not enough on
    its own — transformers leaves a model on the CPU unless it is moved, so
    this was silently running on CPU even on a machine with a GPU. Override
    with RECOLOR_SAM_DEVICE=cpu to force the old behaviour (useful when
    comparing timings, or if VRAM is needed elsewhere)."""
    import torch

    forced = os.environ.get("RECOLOR_SAM_DEVICE")
    if forced:
        return forced
    return "cuda" if torch.cuda.is_available() else "cpu"


def log(msg):
    # stderr, not stdout — sam_worker.py (the persistent worker) reuses
    # load_model()/segment_seeded() from this module and needs stdout kept
    # clean for its JSON-per-line protocol. Doesn't change anything for the
    # one-shot CLI path below: electron.cjs never reads this script's
    # stdout as data, only stderr (for error messages) and the output file.
    print(msg, file=sys.stderr, flush=True)


def sample_points(mask, max_points, seed):
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return []
    if len(xs) <= max_points:
        idx = np.arange(len(xs))
    else:
        idx = np.random.RandomState(seed).choice(len(xs), size=max_points, replace=False)
    return [[int(xs[i]), int(ys[i])] for i in idx]


def to_rgb_uint8(raw):
    if raw.ndim == 2:
        rgb = np.stack([raw] * 3, axis=-1)
    else:
        rgb = raw[..., :3]
    if rgb.dtype != np.uint8:
        rgb = (rgb.astype(np.float64) / rgb.max() * 255).astype(np.uint8) if rgb.max() > 0 else rgb.astype(np.uint8)
    return rgb


def load_model(model_name=None):
    """Loads once — src/backend/eval/run_evaluation.py reuses the same
    model/processor across many simulated clicks instead of reloading per
    call (loading is the expensive part on CPU)."""
    from transformers import Sam2Model, Sam2Processor

    name = model_name or os.environ.get("RECOLOR_SAM_MODEL", DEFAULT_MODEL)
    device = resolve_device()
    log(f"[sam] loading {name} on {device} (first run downloads weights)...")
    model = Sam2Model.from_pretrained(name)
    processor = Sam2Processor.from_pretrained(name)
    model.to(device)
    model.eval()
    return model, processor


def _prepare_inputs(raw, fg, bg, processor):
    """Shared setup for both segment_seeded and segment_seeded_multi: builds
    the point prompts and runs the processor, returning (tensor_inputs,
    original_sizes) ready to feed the model, or None if there's no FG marker
    to prompt with at all."""
    from PIL import Image

    rgb = to_rgb_uint8(raw)
    # Same background prior as Higra (see segmentation_io.add_border_background):
    # the negative points below get sampled from the image border rather than
    # from four corner patches, which spreads them around the frame instead of
    # clustering them at the extremes.
    bg = add_border_background(bg, fg)

    fg_points = sample_points(fg, MAX_POINTS_PER_LABEL, seed=0)
    bg_points = sample_points(bg, MAX_POINTS_PER_LABEL, seed=1)
    if not fg_points:
        return None

    points = fg_points + bg_points
    point_labels = [1] * len(fg_points) + [0] * len(bg_points)

    image = Image.fromarray(rgb)
    inputs = processor(
        images=[image],
        input_points=[[points]],
        input_labels=[[point_labels]],
        return_tensors="pt",
    )
    return inputs


def segment_seeded(raw, fg, bg, model, processor):
    """Core algorithm, no file I/O — returns a boolean FG region mask (or an
    all-False mask if there's no FG marker to prompt with)."""
    import torch

    h, w = fg.shape
    inputs = _prepare_inputs(raw, fg, bg, processor)
    if inputs is None:
        return np.zeros((h, w), dtype=bool)

    # Inputs must live wherever the model does, or torch raises on the first
    # matmul. `original_sizes` is metadata used by post-processing on the CPU,
    # so it deliberately stays behind.
    device = next(model.parameters()).device
    tensor_inputs = {
        k: (v.to(device) if hasattr(v, "to") else v)
        for k, v in inputs.items()
        if k != "original_sizes"
    }

    with torch.no_grad():
        outputs = model(**tensor_inputs, multimask_output=False)

    masks = processor.post_process_masks(outputs.pred_masks.cpu(), inputs["original_sizes"])[0]
    # masks: (point_batch, num_masks, H, W) — one prompt group,
    # multimask_output=False → a single mask per group.
    return masks[0, 0].numpy().astype(bool)


# How many ranked candidates to surface. SAM natively proposes exactly 3
# (its architecture reserves 3 mask "slots" trained to specialize toward
# whole-object/part/sub-part interpretations of an ambiguous prompt) — this
# isn't a tunable we get to pick a different number for without retraining
# the model, so it's a constant, not a parameter with a UI slider.
MAX_CANDIDATES = 3


def segment_seeded_multi(raw, fg, bg, model, processor):
    """Like segment_seeded, but asks SAM for its full set of candidate
    interpretations instead of collapsing to one.

    Why this exists: SAM's own official demo shows the user all 3 ranked
    masks and lets them pick, specifically because the top-1 pick is
    sometimes the wrong one of several plausible readings of an ambiguous
    click — this app used to force `multimask_output=False`, silently
    committing to whatever SAM ranked first with no way to see or recover
    from a wrong guess short of drawing more correction strokes. Surfacing
    all 3 turns that into a zero-extra-strokes fix: press 1/2/3 (or click) to
    pick a different one already sitting in memory, no second backend call.

    Returns (masks, scores): `masks` a list of up to MAX_CANDIDATES boolean
    arrays, `scores` SAM's own predicted IoU for each, BOTH already sorted
    by descending score (so index 0 is always "what single-mask mode would
    have picked") — an empty list for both if there's no FG marker yet.
    """
    import torch

    h, w = fg.shape
    inputs = _prepare_inputs(raw, fg, bg, processor)
    if inputs is None:
        return [], []

    device = next(model.parameters()).device
    tensor_inputs = {
        k: (v.to(device) if hasattr(v, "to") else v)
        for k, v in inputs.items()
        if k != "original_sizes"
    }

    with torch.no_grad():
        outputs = model(**tensor_inputs, multimask_output=True)

    # iou_scores: (point_batch=1, num_prompt_groups=1, num_masks) — one
    # score per candidate, for the one prompt group this app ever sends.
    scores = outputs.iou_scores[0, 0].cpu().numpy()
    masks = processor.post_process_masks(outputs.pred_masks.cpu(), inputs["original_sizes"])[0]
    # masks: (point_batch, num_masks, H, W)

    order = np.argsort(-scores)[:MAX_CANDIDATES]
    ranked_masks = [masks[0, i].numpy().astype(bool) for i in order]
    ranked_scores = [float(scores[i]) for i in order]
    return ranked_masks, ranked_scores


# --- Session-based segmentation -------------------------------------------
#
# The two functions above are what the app shipped, and a simulated user
# correcting selections click by click (docs/TCC/experimentos/usuario.py)
# showed they cannot converge: on the 15 compartments of the sun in "Cidade
# construtiva", no selection reached 90% IoU within ten corrections, even
# picking the best of the three candidates every time. IoU oscillated instead
# of rising (0.64, 0.70, 0.67, ...). Reading _prepare_inputs explains it:
#
#   - at most 5 points per label, DRAWN AT RANDOM from the whole marker. With
#     several strokes, the newest (and usually smallest) correction is often
#     not drawn at all, and the draw changes with every call;
#   - the canvas border (2 px deep, thousands of pixels) is part of the
#     background pool, so a ~200 px red click is almost never drawn against
#     it — removals were effectively ignored;
#   - every call starts from nothing. SAM is trained to receive its own
#     previous mask back along with the new clicks (Kirillov et al., 2023,
#     "Segment Anything", sec. 3), and the app never did that;
#   - the image encoder — the expensive half of the model — ran on every
#     click, although the image never changes between two clicks on it.
#
# ImageSession fixes each: one point per stroke at its centre, no border,
# the chosen candidate's logits fed back as the mask prompt, and the image
# encoded once. Measured on the same 15 compartments, each change helps and
# they compound: 11.0 clicks to 90% IoU (never) -> 3.3, and the whole run
# 48 s -> 6 s. The cache alone gives the 3.4x speed-up without changing a
# single result.
#
# One more thing no prompting fixes: SAM thinks in OBJECTS, not in the areas
# a painter draws. Clicking one ray of the sun, its three readings are the
# whole sun, a group of rays, and the whole painting — every one covers the
# ray, none is just the ray. So when the drawn lines are known, each
# candidate is snapped to them: an area enclosed by lines is taken whole if
# SAM covers at least SNAP_MIN_COVER of it, dropped otherwise, the area under
# a green click is always in and under a red click always out, and the lines
# themselves never are. That is what makes a click "fill the area".
SNAP_MIN_COVER = 0.7  # swept 0.35/0.5/0.7/0.85 on the sun: 3.27/3.27/3.13/2.87


def stroke_points(marker):
    """One (x, y) point per stroke, where its distance transform peaks — the
    centre of a click, the spine of a drag."""
    from scipy import ndimage

    if not marker.any():
        return []
    labels, _ = ndimage.label(marker, structure=np.ones((3, 3), dtype=bool))
    points = []
    for k, sl in enumerate(ndimage.find_objects(labels), start=1):
        stroke = labels[sl] == k
        depth = ndimage.distance_transform_edt(stroke)
        cy, cx = np.unravel_index(int(depth.argmax()), stroke.shape)
        points.append([float(cx + sl[1].start), float(cy + sl[0].start)])
    return points


def snap_to_areas(mask, areas, lines, fg_points, bg_points, min_cover=SNAP_MIN_COVER):
    n = int(areas.max()) + 1
    inside = np.bincount(areas[mask], minlength=n).astype(np.float64)
    total = np.bincount(areas.ravel(), minlength=n).astype(np.float64)
    cover = np.divide(inside, total, out=np.zeros(n), where=total > 0)
    keep = cover >= min_cover
    for x, y in fg_points:
        keep[areas[int(y), int(x)]] = True
    for x, y in bg_points:
        keep[areas[int(y), int(x)]] = False
    keep[0] = False  # label 0 is the lines themselves
    return keep[areas] & ~lines


class ImageSession:
    """SAM2 with one image already encoded, remembering the last answer so
    the next click can refine it."""

    def __init__(self, model, processor, raw, lines=None):
        import torch
        from PIL import Image
        from scipy import ndimage

        self.model, self.processor = model, processor
        self.device = next(model.parameters()).device
        prep = processor(images=[Image.fromarray(to_rgb_uint8(raw))], return_tensors="pt")
        self.sizes = prep["original_sizes"]
        with torch.no_grad():
            self.embeddings = model.get_image_embeddings(prep["pixel_values"].to(self.device))
        self.lines = lines
        self.areas = ndimage.label(~lines)[0] if lines is not None else None
        self._last = None  # (fg, bg, candidate logits in ranked order)

    def _extends_last(self, fg, bg):
        """True when the new markers only ADD strokes to the previous ones —
        the same selection being corrected, not a new one."""
        if self._last is None:
            return False
        last_fg, last_bg, _ = self._last
        return (fg.shape == last_fg.shape and not (last_fg & ~fg).any()
                and not (last_bg & ~bg).any())

    def segment(self, fg, bg, previous_choice=0):
        """Ranked (masks, scores). `previous_choice` is the index, in the
        previous answer, of the candidate the user kept; its logits become
        the mask prompt if these markers extend those."""
        import torch

        fg_points, bg_points = stroke_points(fg), stroke_points(bg)
        if not fg_points:
            self._last = None
            return [], []
        points = fg_points + bg_points
        labels = [1] * len(fg_points) + [0] * len(bg_points)
        inputs = self.processor(input_points=[[points]], input_labels=[[labels]],
                                original_sizes=self.sizes, return_tensors="pt")
        kwargs = {k: inputs[k].to(self.device) for k in ("input_points", "input_labels")}
        if self._extends_last(fg, bg):
            prev = self._last[2]
            kwargs["input_masks"] = prev[min(max(previous_choice, 0), len(prev) - 1)].to(self.device)
        # One point is ambiguous (the part? the whole?) — ask for all three
        # readings. More points already resolve it, and the SAM paper itself
        # recommends a single output then.
        with torch.no_grad():
            out = self.model(**kwargs, image_embeddings=self.embeddings,
                             multimask_output=len(points) == 1)
        scores = out.iou_scores[0, 0].float().cpu().numpy()
        order = np.argsort(-scores)[:MAX_CANDIDATES]
        full = self.processor.post_process_masks(out.pred_masks.float().cpu(), self.sizes)[0][0]
        masks = []
        for i in order:
            m = full[i].numpy().astype(bool)
            if self.areas is not None:
                m = snap_to_areas(m, self.areas, self.lines, fg_points, bg_points)
            masks.append(m)
        low_res = out.pred_masks[0, 0].float().cpu()
        self._last = (fg.copy(), bg.copy(), [low_res[i:i + 1][None] for i in order])
        return masks, [float(scores[i]) for i in order]


def run(input_path, marker_path, output_path):
    gray, raw = load_grayscale(input_path)
    fg, bg = load_markers(marker_path, *gray.shape)

    model, processor = load_model()
    region = segment_seeded(raw, fg, bg, model, processor)

    write_region_overlay(output_path, region)
    log(f"[sam] seeded: {int(region.sum())} px selected")


def main():
    if len(sys.argv) != 4:
        print("Usage: sam_segment_cli.py <input> <marker> <output>", file=sys.stderr)
        sys.exit(2)
    try:
        run(sys.argv[1], sys.argv[2], sys.argv[3])
    except Exception as exc:
        # Surfaced to the renderer's segmentation-error banner (see
        # RecolorFrame.tsx) — the most likely cause on a fresh machine is no
        # access to the Hugging Face Hub for the first-run weight download.
        print(f"[sam] failed: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
