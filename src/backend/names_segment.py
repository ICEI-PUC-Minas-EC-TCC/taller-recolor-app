# src/backend/names_segment.py
# "Propose by names": a list of things a person sees in the painting ("horse",
# "wheel", "shop sign") becomes a set of pieces the Auto Segment tool can
# offer, the same way it offers a Higra hierarchy cut.
#
# Two models, each doing what it is good at -- the recipe Roboflow published
# for GPT-6 Astra + SAM 3 (an LLM finds BOXES, SAM cuts the MASK), with both
# halves running locally:
#   1. Grounding DINO turns each name into boxes (open-vocabulary detection).
#   2. SAM2 turns each box into a mask (box prompt).
# Overlapping masks are composed into a partition, largest first so a small
# piece inside a big one stays visible; whatever no name covered becomes its
# own pieces, so the cut still covers the whole canvas.
#
# Measured on the two figurative works in `test paintings/` (docs/TCC/
# experimentos/ia/, E18): when the person paints object by object and the
# colour follows the objects (Pizzicagnolo at the coarse threshold), accepting
# these pieces reaches the same painted dE as the Select tool with ~20x fewer
# clicks. Where colour crosses objects (Dos hombres) the pieces are too coarse
# and it does not help -- which is why this is an option of Auto Segment and
# not a replacement for anything.
#
# Always fed the GREYSCALE painting: that is the app's use case.

import numpy as np
from scipy import ndimage

DETECTOR = "IDEA-Research/grounding-dino-base"
SAM_BOX_MODEL = "facebook/sam2.1-hiera-large"
DETECT_THRESHOLD = 0.30
TEXT_THRESHOLD = 0.25
DUPLICATE_BOX_IOU = 0.8
MIN_PIECE_PX = 150
# Whatever no name covered is cut into pieces of about this share of the
# canvas (the same scale as Auto Segment's default cut), instead of staying
# one region. Tested by driving the app: with the leftover in one piece, a
# click on "the wall" selected most of the painting.
REST_PIECE_FRACTION = 1 / 120


def _device():
    import torch
    return "cuda" if torch.cuda.is_available() else "cpu"


class Detector:
    """Grounding DINO: names -> labelled boxes with confidence."""

    def __init__(self, name=DETECTOR):
        import torch
        from transformers import AutoProcessor, GroundingDinoForObjectDetection
        self.torch = torch
        self.dev = _device()
        self.proc = AutoProcessor.from_pretrained(name)
        self.model = GroundingDinoForObjectDetection.from_pretrained(name).to(self.dev).eval()

    def detect(self, rgb, names, threshold=DETECT_THRESHOLD, text_threshold=TEXT_THRESHOLD):
        from PIL import Image
        img = Image.fromarray(rgb)
        boxes = []
        # One name per call: with every name in one prompt Grounding DINO
        # truncates the text and blurs the labels of similar names together.
        for name in names:
            inputs = self.proc(images=img, text=[[name]], return_tensors="pt").to(self.dev)
            with self.torch.no_grad():
                out = self.model(**inputs)
            res = self.proc.post_process_grounded_object_detection(
                out, inputs["input_ids"], threshold=threshold, text_threshold=text_threshold,
                target_sizes=[img.size[::-1]])[0]
            for box, score in zip(res["boxes"].cpu().numpy(), res["scores"].cpu().numpy()):
                boxes.append({"name": name, "box": [float(v) for v in box], "score": float(score)})
        return boxes


class BoxCutter:
    """SAM2 with box prompts: one mask per box, the image encoded once."""

    def __init__(self, name=SAM_BOX_MODEL):
        import torch
        from transformers import Sam2Model, Sam2Processor
        self.torch = torch
        self.dev = _device()
        self.proc = Sam2Processor.from_pretrained(name)
        self.model = Sam2Model.from_pretrained(name).to(self.dev).eval()

    def cut(self, rgb, boxes, batch=32):
        from PIL import Image
        if not boxes:
            return []
        img = Image.fromarray(rgb)
        prep = self.proc(images=img, return_tensors="pt")
        with self.torch.no_grad():
            emb = self.model.get_image_embeddings(prep["pixel_values"].to(self.dev))
        masks = []
        for i in range(0, len(boxes), batch):
            chunk = [b["box"] for b in boxes[i:i + batch]]
            inputs = self.proc(images=img, input_boxes=[chunk], return_tensors="pt")
            kw = {k: v.to(self.dev) for k, v in inputs.items()
                  if k not in ("original_sizes", "pixel_values")}
            with self.torch.no_grad():
                out = self.model(**kw, image_embeddings=emb, multimask_output=False)
            ms = self.proc.post_process_masks(out.pred_masks.float().cpu(),
                                              inputs["original_sizes"])[0]
            for j in range(ms.shape[0]):
                masks.append(ms[j, 0].numpy().astype(bool))
        return masks


def drop_duplicate_boxes(boxes, max_iou=DUPLICATE_BOX_IOU):
    """Two near-identical boxes (one object found under two names) become
    one -- the more confident."""
    def iou(a, b):
        x0, y0 = max(a[0], b[0]), max(a[1], b[1])
        x1, y1 = min(a[2], b[2]), min(a[3], b[3])
        inter = max(0, x1 - x0) * max(0, y1 - y0)
        union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
        return inter / union if union > 0 else 0
    kept = []
    for b in sorted(boxes, key=lambda b: -b["score"]):
        if all(iou(b["box"], k["box"]) < max_iou for k in kept):
            kept.append(b)
    return kept


def _split_components(labels):
    out = np.zeros(labels.shape, dtype=np.int32)
    k = 0
    for r in np.unique(labels):
        comp, n = ndimage.label(labels == r)
        for c in range(1, n + 1):
            out[comp == c] = k
            k += 1
    return out


def _subdivide(gray, mask, n_pieces):
    """Cut one leftover region into ~n_pieces with the Higra area hierarchy
    (the cut Auto Segment uses), on its own bounding box. Labels 1..k
    inside `mask` (bbox-shaped array), 0 outside."""
    import higra as hg
    from skimage import filters
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    sub = filters.gaussian(gray[y0:y1, x0:x1], sigma=1.5)
    graph = hg.get_4_adjacency_graph(sub.shape)
    weights = hg.weight_graph(graph, sub, hg.WeightFunction.L1)
    tree, altitudes = hg.watershed_hierarchy_by_area(graph, weights)
    cut = hg.labelisation_horizontal_cut_from_num_regions(tree, altitudes, max(2, n_pieces))
    out = np.zeros(gray.shape, dtype=np.int64)
    out[y0:y1, x0:x1] = np.where(mask[y0:y1, x0:x1], cut + 1, 0)
    return out


def compose(masks, shape, min_px=MIN_PIECE_PX, gray=None):
    """Loose masks (overlapping, not covering everything) -> a partition.
    Largest first, so a small piece inside a big one stays on top -- the
    order SAM's own automatic mask generator draws in. Uncovered space
    becomes pieces of its own; crumbs (ragged mask edges, 1-2 px holes)
    join the nearest piece, because nobody accepts a 30 px piece."""
    h, w = shape
    labels = np.full((h, w), -1, dtype=np.int32)
    order = sorted(range(len(masks)), key=lambda i: -int(masks[i].sum()))
    for j, i in enumerate(order):
        labels[masks[i]] = j
    nxt = len(masks)
    rest = labels < 0
    if rest.any():
        comp, n = ndimage.label(rest)
        sizes = np.bincount(comp.ravel())
        target = max(min_px, int(h * w * REST_PIECE_FRACTION))
        for c in range(1, n + 1):
            if sizes[c] < min_px:
                continue
            region = comp == c
            if gray is not None and sizes[c] > 1.5 * target:
                parts = _subdivide(gray, region, int(round(sizes[c] / target)))
                for p in np.unique(parts[region]):
                    labels[region & (parts == p)] = nxt
                    nxt += 1
            else:
                labels[region] = nxt
                nxt += 1
        left = labels < 0
        if left.any() and (~left).any():
            _, idx = ndimage.distance_transform_edt(left, return_indices=True)
            labels[left] = labels[idx[0][left], idx[1][left]]
        labels[labels < 0] = 0
    for _ in range(3):
        labels = _split_components(labels)
        sizes = np.bincount(labels.ravel())
        crumbs = sizes[labels] < min_px
        if not crumbs.any() or crumbs.all():
            break
        _, idx = ndimage.distance_transform_edt(crumbs, return_indices=True)
        labels[crumbs] = labels[idx[0][crumbs], idx[1][crumbs]]
    return _split_components(labels)


def pieces_from_boxes(rgb, boxes, cutter, min_px=MIN_PIECE_PX, gray=None):
    """(label_map, boxes_kept). Box source can be the detector or an LLM.
    With `gray`, the unnamed rest is cut into pieces too (the app); without
    it, it stays whole (the E18 experiment, kept reproducible)."""
    boxes = drop_duplicate_boxes(boxes)
    masks = [m for m in cutter.cut(rgb, boxes) if m.sum() >= min_px]
    return compose(masks, rgb.shape[:2], min_px, gray), boxes


def pieces_from_names(rgb, names, detector, cutter, min_px=MIN_PIECE_PX, gray=None):
    """(label_map, boxes_kept)."""
    return pieces_from_boxes(rgb, detector.detect(rgb, names), cutter, min_px, gray)
