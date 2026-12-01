# src/backend/higra_segment_cli.py
# Real Higra-based segmentation (docs/roadmap.md Fase C) — the production
# path for the "Select" tool (replacing the Sobel+watershed placeholder in
# segment_cli.py, which was always labeled as a stand-in — see its own
# header comment) and the "Auto Segment" hierarchy view.
#
# Two modes, one process (they share graph/edge-weight construction):
#
#   python higra_segment_cli.py seeded <input.png> <marker.png> <output.png>
#     Marker-based segmentation (green=FG, red=BG — see segmentation_io.py),
#     via hg.labelisation_seeded_watershed on the pixel-adjacency graph.
#     Same input/output contract as sam_segment_cli.py — that's what makes
#     the Higra-vs-SAM comparison mode (Fase C item 10) possible.
#
#   python higra_segment_cli.py hierarchy <input.png> <output.png> <num_regions> [<labels.png>]
#     No markers — builds the watershed hierarchy
#     (hg.watershed_hierarchy_by_dynamics — see run_hierarchy for why not
#     by_area) and cuts it at the requested granularity
#     (hg.labelisation_horizontal_cut_from_num_regions),
#     writing region BOUNDARIES as the overlay (not fills, so the wire
#     format stays the same alpha-only PNG the frontend already decodes —
#     no multi-color label format needed). This is the hierarchy level
#     slider (Fase C item 12). When <labels.png> is given it also writes the
#     region ids as a packed RGB PNG (segmentation_io.write_label_map), which
#     is what lets a click in the Auto Segment tool become a selection
#     locally instead of costing another full hierarchy rebuild.
#
# Perf note (see docs/architecture.md): each call rebuilds the hierarchy
# from scratch in a new subprocess, same as the rest of this app's
# segmentation pipeline today. Fine for the image sizes this app targets;
# a persistent process caching the hierarchy per image is the next
# optimization if this becomes a bottleneck — not needed to validate the
# Fase C comparison/evaluation work itself.

import os
import sys
import numpy as np
import higra as hg
from skimage import filters

from segmentation_io import (
    load_grayscale,
    load_markers,
    write_region_overlay,
    write_boundary_overlay,
    write_label_map,
    add_border_background,
    drop_armature_from_seed,
    largest_connected_component,
    enclosing_lines_cached,
    trim_strokes_to_target,
    smooth_label_boundaries,
)

# Edge weights are taken from a blurred copy of the image, not the raw pixels.
# These are photographs of oil on canvas: the brushwork and canvas weave put a
# high-frequency texture everywhere, and weighting on raw grayscale reads that
# texture as structure — the median edge weight (the "noise floor") lands close
# enough to the painting's actual black armature that a watershed cannot tell
# them apart. Blurring first collapses the texture without moving the drawn
# lines, which are far wider than the kernel.
#
# 1.5 was picked by sweeping 0/1/1.5/2/3/4 over the whole 20-click battery on
# both test paintings and comparing worst cases, not by tuning one example
# (which is how the corner heuristic this replaced went wrong). Largest single
# selection, as a share of canvas: 48% at sigma 0, 35% at 1.0, **29% at 1.5**,
# 57% at 2.0, 44% at 3.0, 44% at 4.0 — and 1.5 is the only value that leaves no
# click returning an empty region. It is a parameter, not a constant, precisely
# because 20 clicks on 2 images is a thin basis: run_evaluation.py can sweep it,
# and the Auto Segment tool gives the user a real granularity control that does
# not depend on it. See docs/findings.md.
SMOOTH_SIGMA = 1.5

# Auto Segment's boundary smoothing, in pixels of a ~700px image (see
# run_hierarchy).
BOUNDARY_SMOOTH_SIGMA = 2.5


def log(msg):
    print(msg, file=sys.stderr, flush=True)  # stderr — see sam_segment_cli.py's log() for why


def build_graph(gray, sigma=SMOOTH_SIGMA):
    graph = hg.get_4_adjacency_graph(gray.shape)
    source = filters.gaussian(gray, sigma=sigma) if sigma and sigma > 0 else gray
    edge_weights = hg.weight_graph(graph, source, hg.WeightFunction.L1)
    return graph, edge_weights


def segment_seeded(gray, fg, bg, sigma=SMOOTH_SIGMA, connected=True, lines=None, graph=None):
    """Core algorithm, no file I/O — returns a boolean FG region mask.
    Factored out of run_seeded() so src/backend/eval/run_evaluation.py can
    call it directly per simulated click without a subprocess+PNG
    round-trip per call (the CLI path below still exists for the app's
    live IPC calls, which do need a subprocess boundary).

    `lines` (a boolean mask from segmentation_io.detect_lines) turns on the
    line-aware path — see segment_seeded_with_lines. Without it this is the
    original algorithm, unchanged, which the evaluation keeps as its
    baseline.

    `graph`, if given, is build_graph(gray, sigma) computed earlier: the
    persistent worker (higra_worker.py) keeps it per image, since it depends
    only on the image and was being rebuilt on every stroke."""
    if lines is not None:
        return segment_seeded_with_lines(gray, fg, bg, lines, sigma, connected, graph)
    h, w = gray.shape
    seed_fg = drop_armature_from_seed(fg, gray)
    bg = add_border_background(bg, seed_fg)
    graph, edge_weights = graph if graph is not None else build_graph(gray, sigma)
    seeds = np.zeros((h, w), dtype=np.int32)
    seeds[seed_fg] = 1
    seeds[bg] = 2
    labels = hg.labelisation_seeded_watershed(graph, edge_weights, seeds.ravel(), background_label=0)
    region = labels.reshape(h, w) == 1
    if connected:
        # seed_fg, not fg: if the stroke grazed a line, those pixels were never
        # seeded and may well not be in the region, which would make this filter
        # find no anchor at all.
        region = largest_connected_component(region, seed_fg)
    return region


# Two changes on top of the plain seeded watershed, one per defect described
# in segmentation_io's "Drawn lines" block:
#
#   - The drawn lines become a BARRIER: every graph edge touching a line pixel
#     gets a weight no painted edge can reach, and the lines are cut out of
#     the result. A green click inside the sun's face then floods exactly the
#     face — the flood cannot cross the ring, and every black mark inside the
#     face is excluded. This is what a person means by "this area" in a
#     painting whose areas are drawn in black. The watershed still decides
#     wherever a line has a gap, from the gradient, as before.
#   - Every stroke is trimmed to the kind of thing under its middle before it
#     seeds anything. A red click centred on the 6 px mouth now seeds only the
#     mouth, not the face pixels the 32 px brush happens to cover — which is
#     what split the face in two.
#
# A first version made the lines background SEEDS instead of a barrier, and it
# failed in a new way: the line mask includes each stroke's light rim, so the
# seeds entered the face almost for free and the watershed split the flat face
# among the green click and the marks inside it (IoU 0.19 for one click on the
# sun's face). A seed placed on the very boundary it is supposed to respect
# is fragile by construction; a barrier is not.
#
# Both are skipped when the user is pointing AT the lines — EVERY green stroke
# centred on a line: then the line is what they want selected. Every, not
# most: with a majority rule, a user correcting a selection with a second
# green click that happened to land on a line flipped the whole tool into
# line mode, and the selection jumped from the area to the armature and back
# (IoU 0.85, 0.00, 0.85, 0.00 over successive clicks in the evaluation).
LINE_BARRIER_WEIGHT = 10.0  # edge weights are grey differences in [0, 1]


def segment_seeded_with_lines(gray, fg, bg, lines, sigma=SMOOTH_SIGMA, connected=True, graph=None):
    h, w = gray.shape
    seed_fg, fg_on_lines = trim_strokes_to_target(fg, lines)
    seed_bg, _ = trim_strokes_to_target(bg, lines)
    selecting_lines = fg.any() and fg_on_lines == 1.0
    seed_bg = add_border_background(seed_bg, seed_fg)

    graph, edge_weights = graph if graph is not None else build_graph(gray, sigma)
    if not selecting_lines:
        src, dst = graph.edge_list()
        flat = lines.ravel()
        edge_weights = np.where(flat[src] | flat[dst], LINE_BARRIER_WEIGHT, edge_weights)
    seeds = np.zeros((h, w), dtype=np.int32)
    seeds[seed_fg] = 1
    seeds[seed_bg & ~seed_fg] = 2
    labels = hg.labelisation_seeded_watershed(graph, edge_weights, seeds.ravel(), background_label=0)
    region = labels.reshape(h, w) == 1
    if not selecting_lines:
        region &= ~lines
    if connected:
        region = largest_connected_component(region, seed_fg)
    return region


def run_seeded(input_path, marker_path, output_path):
    gray, _ = load_grayscale(input_path)
    h, w = gray.shape
    fg, bg = load_markers(marker_path, h, w)
    # RECOLOR_HIGRA_LINES=0 restores the original line-blind behaviour, for
    # comparing the two in the running app.
    use_lines = os.environ.get("RECOLOR_HIGRA_LINES", "1") != "0"
    lines = enclosing_lines_cached(gray, input_path) if use_lines else None
    region = segment_seeded(gray, fg, bg, lines=lines)
    write_region_overlay(output_path, region)
    log(f"[higra] seeded: {int(region.sum())} px selected")


# by_area (the original choice) merges the SMALLEST region first, regardless
# of how strong the edge around it is — so on a painting with many small
# compartments (a fish's fin, a ladder's rungs, a clock's hands), those merge
# away long before two large flat panels separated by only a faint gradient
# do. Compared against a human looking at the actual canvas and pointing at
# the drawn lines, that is backwards: a thick, high-contrast black outline
# should survive an aggressive cut even if it bounds a tiny shape, and a weak
# gradient between two big areas should not.
#
# by_dynamics instead merges the WEAKEST boundary first (dynamics ~ how much
# "flooding" separates two adjacent minima — Cousty & Najman, "Incremental
# algorithm for hierarchical minimum spanning forests and saliency of
# watershed cuts", ISMM 2011; Najman, Cousty & Perret, "Playing with
# Kruskal", ISMM 2013), so a strong line survives almost all the way up the
# hierarchy no matter how small a shape it encloses. Same function signature,
# same rest of the pipeline — only this call changed. Compared side by side
# on `abstract_house.jpg` at num_regions=40 (see docs/TCC): by_area's cut
# missed the fish, the ladder rungs, the bottle, the heart/circle detail
# entirely (still mostly missing even at 80 regions); by_dynamics' cut at 40
# already traces essentially every drawn line in the painting, and 80 adds
# almost nothing over it — the reported "only goes up to 40 and it's not
# enough" turned out to be this, not the slider's ceiling.
#
# Back to by_area (2026-10-13), because the cut is not only drawn: it is what
# the person CLICKS. Measured as pieces, by_dynamics leaves one region
# covering 99.6-99.8% of the canvas plus specks -- on Pizzicagnolo, Dos
# hombres, Cidade construtiva (1942) and abstract_house alike, at 40 and at
# 120 regions -- so "click the house" or "click the coat" selected the whole
# painting. by_area at the same N gives balanced pieces (largest 7-18% at 40,
# 2-4% at 120): the house, the clock, the man and the vessel are each a piece
# (side by side in docs/TCC/experimentos/ia/_criterios_abstract_house.png).
# The tiny enclosed symbols the by_dynamics cut kept (fish, heart) are what
# the Select tool, with drawn lines as walls, is for; and the slider now goes
# to 200 so finer pieces are there when wanted. The batteries had already
# recommended by_area for partitions (RESULTADOS.md, CRITERIO_PRINCIPAL).
def run_hierarchy(input_path, output_path, num_regions, labels_path=None):
    gray, _ = load_grayscale(input_path)
    graph, edge_weights = build_graph(gray)
    tree, altitudes = hg.watershed_hierarchy_by_area(graph, edge_weights)
    cut = hg.labelisation_horizontal_cut_from_num_regions(tree, altitudes, num_regions)
    _, remapped = np.unique(cut, return_inverse=True)
    # Smoothed (2026-10-14, E23 auto_segment_qualidade.py): the watershed
    # puts boundaries through the canvas texture where there is no edge, as
    # staircases, and leaves thin spurs along dark strokes. A sigma-2.5 vote
    # (scaled with the image) cut boundary length 17% at 80 pieces on the 5
    # reference works with the same colour purity and ceiling dE.
    sigma = BOUNDARY_SMOOTH_SIGMA * max(1.0, max(gray.shape) / 700.0)
    label_map = smooth_label_boundaries(remapped.reshape(gray.shape), sigma)
    write_boundary_overlay(output_path, label_map)
    # Region ids alongside the boundaries, so a click in the app can become a
    # selection without another 11-second round trip through this script.
    if labels_path:
        write_label_map(labels_path, label_map)
    log(f"[higra] hierarchy: {num_regions} regions requested, {len(np.unique(label_map))} produced")


def main():
    if len(sys.argv) < 2:
        print("Usage: higra_segment_cli.py seeded|hierarchy ...", file=sys.stderr)
        sys.exit(2)

    mode = sys.argv[1]
    if mode == "seeded":
        if len(sys.argv) != 5:
            print("Usage: higra_segment_cli.py seeded <input> <marker> <output>", file=sys.stderr)
            sys.exit(2)
        run_seeded(sys.argv[2], sys.argv[3], sys.argv[4])
    elif mode == "hierarchy":
        if len(sys.argv) not in (5, 6):
            print("Usage: higra_segment_cli.py hierarchy <input> <output> <num_regions> [<labels_out>]", file=sys.stderr)
            sys.exit(2)
        run_hierarchy(sys.argv[2], sys.argv[3], int(sys.argv[4]),
                      sys.argv[5] if len(sys.argv) == 6 else None)
    else:
        print(f"Unknown mode: {mode}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
