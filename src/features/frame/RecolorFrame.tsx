// src/features/frame/RecolorFrame.tsx
// The "EditorArea" for one open image (design doc §28): ContextOptionsBar on
// top, canvas viewport in the middle, StatusBar at the bottom — all three
// share the same zoom/rect state, so they're kept together in one component
// rather than lifted to App.tsx (that would mean prop-drilling frame
// internals through App for no benefit, since only one document is ever
// edited at a time today).
//
// Canvas viewport: shows one image, a selection overlay aligned to the image
// (pixel-for-pixel with naturalWidth/naturalHeight), exports the mask to PNG,
// calls Python via window.electronAPI.runSegmentation, and renders the
// returned overlay exactly on top of the image. Drag = add to selection
// (value=1), right-drag = subtract (value=2). Debounced calls to avoid
// spamming Python.
//
// Layers: `layers` (from App.tsx, one per committed selection — see
// "Add Layer" in ContextOptionsBar) are composited into a <canvas> stacked
// on top of the base image, using recolorRegion() (utils/recolor.ts) —
// cluster-preserving hue shift, not a flat fill. `getCompositeDataUrl()`
// (exposed via ref) is how App.tsx's Bake pulls the flattened result out.
//
// Positioning: RecolorCanvas (base + segmentation-overlay <img>s), the
// composite <canvas>, and BrushOverlay (the selection <canvas>) all receive
// the SAME `rect`, computed here from getContainedRect()/getScaledRect() —
// a single source of truth for "where does the image live inside the
// frame", instead of each layer independently guessing via CSS. Those used
// to drift apart whenever the image's aspect ratio didn't match the
// frame's (see docs/findings.md).

import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import RecolorCanvas from "./RecolorCanvas";
import BrushOverlay from "./BrushOverlay";
import PointerPaintLayer from "./PointerPaintLayer";
import MagneticLassoOverlay from "./MagneticLassoOverlay";
import ContextOptionsBar, { type AutoSegMode } from "./ContextOptionsBar";
import StatusBar from "./StatusBar";
import { getContainScale, getScaledRect, type ContainedRect } from "./utils/containedRect";
import { recolorRegion } from "./utils/recolor";
import { computeGradientField, type GradientField } from "./utils/magneticLasso";
import { dataUrlToAlphaMask, getImageNaturalSize } from "./utils/imageIO";
import { DEFAULT_RAMP_LOWLIGHT, DEFAULT_RAMP_HIGHLIGHT } from "@/features/sidebar/palette";
import { runSegmentation, runSegmentationMulti, runHierarchySegmentation, runNamesSegmentation, registerImage, releaseImage, warmSam, warmHigra } from "@/services/electronAPI";
import type { ToolType, Layer, SegMethod, SelectionInfo, FrameState, LayerSource } from "@/types/app";
import { useBrush } from "./hooks/useBrush";
import { summarizeArea, type AreaSummary } from "@/features/ai/areas";
import SelectionOutline from "./SelectionOutline";

interface RecolorFrameProps {
    imageData: { src: string; name: string };
    tool: ToolType;
    layers: Layer[];
    activeLayerId: string | null;
    onCommitSelection: (maskAlpha: Uint8ClampedArray, source: LayerSource) => void;
    // Brush/Eraser paint straight into the active layer's mask — the layer
    // itself lives in App.tsx (per-tab state), so painting is reported up
    // rather than handled locally like the segmentation marker mask is.
    onPaintLayer: (
        x: number,
        y: number,
        radius: number,
        width: number,
        height: number,
        erase: boolean,
        prev?: { x: number; y: number }
    ) => void;
    // Everything the inspector needs to be contextual (see RightSidebar.tsx):
    // the decoded image size, the live selection, and one line of backend
    // status for the status bar. Reported up rather than lifted out, so the
    // frame stays the only owner of zoom/mask/overlay state — same reasoning
    // as the imperative handle below. Must be a stable identity in the
    // parent (App wraps it in useCallback); this fires from an effect.
    onFrameState: (state: FrameState) => void;
}

export interface RecolorFrameHandle {
    // Flattened (base image + all visible layers) as a PNG data URL, or
    // null if the image hasn't finished loading yet. Used by App.tsx's Bake.
    getCompositeDataUrl: () => string | null;
    // Exposed so the topbar menu (App.tsx) can drive frame-internal state
    // without lifting it — same pattern as getCompositeDataUrl.
    clearSelection: () => void;
    // "Create layer" lives in the inspector now, but the selection it
    // commits still lives here.
    commitSelection: () => void;
    zoomIn: () => void;
    zoomOut: () => void;
    zoomFit: () => void;
    zoom100: () => void;
    // Tab-key shortcut target (App.tsx) — Original -> Result -> Split ->
    // Original, the Blender-viewport-toggle idea the view mode buttons are
    // built on. A no-op with nothing to compare (no visible layer, or
    // Compare mode already owns this canvas).
    cycleViewMode: () => void;
    // 1/2/3-key shortcut target (App.tsx) — picks one of SAM's ranked
    // candidates. A no-op outside single-method SAM or before a candidate
    // set has arrived; App.tsx doesn't track segMethod, so it fires this
    // unconditionally on any digit press and leaves the guard here, same
    // division of responsibility as cycleViewMode.
    selectSamCandidate: (index: number) => void;
    // The areas selected right now, numbered as they are drawn on the canvas
    // (AI colour assistant, features/ai): each Auto Segment piece picked
    // with click / Ctrl-click / Shift-click is one area; any other single
    // selection is area 1.
    getSelectionAreas: () => (AreaSummary & { alpha: Uint8ClampedArray })[];
    // Auto Segment > By names, driven from outside (the assistant's "Find").
    // The caller switches the tool to autoSegment first.
    findByNames: (names: string) => void;
    // The painting's own (grey) pixels, for the marked image the assistant
    // sends to GPT (features/ai/markedImage.ts).
    getBaseImageData: () => ImageData | null;
}

// The backend takes ~3-5s per seeded call on a 1399x2000 painting, so a 120ms
// debounce (what this was) fires several overlapping runs per drag: measured at
// 5 calls for one ~2s selection, 4 of them starting while the previous was
// still running. 500ms is short enough to still feel live while a stroke is in
// progress and long enough that a normal drag resolves to one or two calls.
// The stale-response guard below handles whatever still overlaps.
const DEBOUNCE_MS = 500;
// A hierarchy rebuild costs ~11s at 1399x2000 — measured — so the granularity
// slider needs a much longer settle than a seeded call.
const HIERARCHY_DEBOUNCE_MS = 900;
const ZERO_RECT: ContainedRect = { x: 0, y: 0, width: 0, height: 0 };

// The three view-mode states, in cycle order (see cycleViewMode) and the
// order their buttons render in.
const VIEW_MODES = ["grayscale", "result", "split"] as const;
type ViewMode = (typeof VIEW_MODES)[number];
const VIEW_MODE_LABEL: Record<ViewMode, string> = {
    grayscale: "Original",
    result: "Result",
    split: "Split",
};
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.25;
// Compare mode (Fase C) layout — a fixed gap between the two panes, no
// other chrome needs accounting for since pane labels/status float over
// the image via absolute positioning rather than taking up their own row.
const COMPARE_GAP = 8;

// Breathing room between the painting and the panels around it, applied to
// the "Fit" scale (not to 100% or to any explicit zoom — those mean what
// they say). Without it, Fit pushed the artwork's edges flush against the
// tool rail and the inspector, which is precisely when a work surface stops
// reading as a work surface. 48 is the intended figure; it scales down on a
// small window so the image never gets squeezed out to make room for margin.
const CANVAS_PAD = 48;
const COMPARE_PAD = 16;

function safePad(containerWidth: number, containerHeight: number, ideal: number): number {
    return Math.min(ideal, Math.floor(Math.min(containerWidth, containerHeight) * 0.15));
}

// getContainScale, but leaving a margin: the SCALE is computed against the
// padded box, the rect is still centred in the full one.
function fitWithPadding(
    containerWidth: number,
    containerHeight: number,
    naturalWidth: number,
    naturalHeight: number,
    ideal: number
): number {
    const pad = safePad(containerWidth, containerHeight, ideal);
    return getContainScale(
        Math.max(containerWidth - pad * 2, 1),
        Math.max(containerHeight - pad * 2, 1),
        naturalWidth,
        naturalHeight
    );
}

// Keeps at least this many CSS pixels of the image on screen along each
// axis — without a clamp, zooming in a lot toward a point near an edge/
// corner (or a big drag) can push the whole image out of the container,
// leaving only empty canvas visible. Reported as the image looking
// "deformada"/broken at high zoom (docs/findings.md) — nothing was
// actually warped, but a mostly-empty frame reads the same way to a user.
const MIN_VISIBLE_PX = 80;

function clampPanOffset(
    offset: { x: number; y: number },
    base: ContainedRect,
    containerSize: { w: number; h: number }
): { x: number; y: number } {
    function clampAxis(value: number, basePos: number, baseSize: number, containerLength: number): number {
        const maxOffset = containerLength - MIN_VISIBLE_PX - basePos;
        const minOffset = MIN_VISIBLE_PX - baseSize - basePos;
        // Image smaller than the visibility margin on this axis (e.g. at a
        // low zoom level) — minOffset > maxOffset would fight centering
        // itself, so leave it unclamped rather than force a contradiction.
        if (minOffset > maxOffset) return value;
        return Math.min(maxOffset, Math.max(minOffset, value));
    }
    return {
        x: clampAxis(offset.x, base.x, base.width, containerSize.w),
        y: clampAxis(offset.y, base.y, base.height, containerSize.h),
    };
}

// Unpacks the Auto Segment label map (segmentation_io.write_label_map): one
// region id per pixel, packed into RGB as r<<16 | g<<8 | b.
async function decodeLabelMap(dataUrl: string, w: number, h: number): Promise<Uint32Array> {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    // Nearest-neighbour: interpolating ids would invent regions that don't exist.
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const labels = new Uint32Array(w * h);
    for (let i = 0; i < labels.length; i++) {
        const p = i * 4;
        labels[i] = (data[p] << 16) | (data[p + 1] << 8) | data[p + 2];
    }
    return labels;
}

// Unpacks a SAM multi-candidate overlay (segmentation_io.write_multi_region_
// overlay): up to 3 independent boolean masks, one per R/G/B channel.
async function decodeMultiMask(dataUrl: string, w: number, h: number): Promise<Uint8ClampedArray[]> {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const masks = [0, 1, 2].map(() => new Uint8ClampedArray(w * h));
    for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        for (let ch = 0; ch < 3; ch++) masks[ch][i] = data[p + ch] > 127 ? 255 : 0;
    }
    return masks;
}

// Same colour/alpha convention as segmentation_io.write_region_overlay
// (SELECTION_RGB / OVERLAY_ALPHA) — a SAM candidate switched locally (no
// backend round trip) still needs to look exactly like the overlay a fresh
// backend call would have drawn, or picking candidate 2 would visibly
// "downgrade" the selection's rendering for no reason a user could see.
const SAM_CANDIDATE_RGB = [33, 92, 126] as const;
const SAM_CANDIDATE_ALPHA = 90;

function tintMaskToOverlayDataUrl(mask: Uint8ClampedArray, w: number, h: number): string {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    const im = ctx.createImageData(w, h);
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const p = i * 4;
        im.data[p] = SAM_CANDIDATE_RGB[0];
        im.data[p + 1] = SAM_CANDIDATE_RGB[1];
        im.data[p + 2] = SAM_CANDIDATE_RGB[2];
        im.data[p + 3] = SAM_CANDIDATE_ALPHA;
    }
    ctx.putImageData(im, 0, 0);
    return c.toDataURL("image/png");
}

// A hierarchy cut, indexed so that "the region under the cursor" and "that
// region as a mask" are both cheap.
//
// Finding the label is already O(1) — one lookup into the per-pixel map. It
// was building the MASK that cost a full ~2.8M-pixel scan, and although that
// only ran when the label changed, crossing a boundary is exactly when the
// pointer is moving: a ~20ms scan inside a pointermove handler overruns a
// 60Hz frame and shows up as a cursor that drags slightly.
//
// So the pixels are grouped by region ONCE, right after the cut is decoded
// (two linear passes, against a segmentation call that costs seconds), and
// building a region's mask afterwards is O(pixels in that region) instead of
// O(pixels in the image) — for a typical region, a hundredth of the work.
interface RegionIndex {
    // Per-pixel label. The O(1) "what am I pointing at" lookup.
    labels: Uint32Array;
    // Every pixel index, grouped by region (counting sort).
    order: Uint32Array;
    // Where each region's run sits inside `order`.
    slots: Map<number, { offset: number; count: number }>;
}

function buildRegionIndex(labels: Uint32Array): RegionIndex {
    const counts = new Map<number, number>();
    for (let i = 0; i < labels.length; i++) {
        counts.set(labels[i], (counts.get(labels[i]) ?? 0) + 1);
    }
    const slots = new Map<number, { offset: number; count: number }>();
    const cursors = new Map<number, number>();
    let offset = 0;
    for (const [label, count] of counts) {
        slots.set(label, { offset, count });
        cursors.set(label, offset);
        offset += count;
    }
    const order = new Uint32Array(labels.length);
    for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        const cursor = cursors.get(label)!;
        order[cursor] = i;
        cursors.set(label, cursor + 1);
    }
    return { labels, order, slots };
}

// The mask for one region. Allocating the (zero-filled) buffer is the only
// full-length operation left, and a calloc of a few MB is sub-millisecond;
// the fill itself touches just this region's pixels.
function regionMask(index: RegionIndex, label: number): Uint8ClampedArray | null {
    const slot = index.slots.get(label);
    if (!slot) return null;
    const alpha = new Uint8ClampedArray(index.labels.length);
    const { order } = index;
    const end = slot.offset + slot.count;
    for (let k = slot.offset; k < end; k++) alpha[order[k]] = 255;
    return alpha;
}

function maskToPNG(mask: Uint8ClampedArray, w: number, h: number): string {
    // Encode 1=FG (green), 2=BG (red) into an RGBA PNG (others transparent).
    // This is the wire format sent to segment_cli.py — unrelated to how the
    // selection is *displayed* (see BrushOverlay.tsx for that).
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    const im = ctx.createImageData(w, h);
    for (let i = 0; i < mask.length; i++) {
        const v = mask[i];
        const p = i * 4;
        if (v === 1) { // green
            im.data[p+0] = 0;
            im.data[p+1] = 255;
            im.data[p+2] = 0;
            im.data[p+3] = 255;
        } else if (v === 2) { // red
            im.data[p+0] = 255;
            im.data[p+1] = 0;
            im.data[p+2] = 0;
            im.data[p+3] = 255;
        } else {
            im.data[p+3] = 0;
        }
    }
    ctx.putImageData(im, 0, 0);
    return c.toDataURL("image/png");
}

// Auto Segment's two region tints. Same pigment, two strengths, so "the one
// I am pointing at" and "the one I have chosen" read as one visual idea at
// two volumes rather than as two competing colours.
const SUN_RGB = [217, 162, 39] as const;
const HOVER_ALPHA = 46;   // ~18% — enough to read a region's extent
const PICK_ALPHA = 120;   // the actual selection, unmistakable

function useRegionTint(mask: Uint8ClampedArray | null, nat: { w: number; h: number } | null, alpha: number) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !nat) return;
        canvas.width = nat.w;
        canvas.height = nat.h;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, nat.w, nat.h);
        if (!mask) return;
        const im = ctx.createImageData(nat.w, nat.h);
        for (let i = 0; i < mask.length; i++) {
            if (!mask[i]) continue;
            const p = i * 4;
            im.data[p] = SUN_RGB[0];
            im.data[p + 1] = SUN_RGB[1];
            im.data[p + 2] = SUN_RGB[2];
            im.data[p + 3] = alpha;
        }
        ctx.putImageData(im, 0, 0);
    }, [mask, nat, alpha]);
    return canvasRef;
}

// Pane labels identify a pane; they are not actions, and they used to be
// solid ochre/blue tiles sitting on the artwork. A neutral chip with a small
// colour-coded mark identifies it just as well and lets the two paintings
// underneath be the brightest things in the comparison, which is the entire
// point of a comparison view.
const PaneLabel: React.FC<{ children: React.ReactNode; accentClass?: string }> = ({ children, accentClass }) => (
    <span className="absolute top-2 left-2 flex items-center gap-1.5 font-label text-[10px] font-semibold uppercase tracking-wide text-fg bg-bg/85 border border-border px-1.5 py-0.5 pointer-events-none">
        {accentClass && <span className={`w-1.5 h-1.5 ${accentClass}`} aria-hidden />}
        {children}
    </span>
);

const RecolorFrame = forwardRef<RecolorFrameHandle, RecolorFrameProps>(({ imageData, tool, layers, activeLayerId, onCommitSelection, onPaintLayer, onFrameState }, ref) => {
    const imgRef = useRef<HTMLImageElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
    // Raw pixels of the base image at natural resolution, captured once it
    // loads — every layer recolor pass starts from this, never from a
    // previously-composited frame (so toggling/removing a layer is exact).
    const baseImageDataRef = useRef<ImageData | null>(null);

    // Natural dimensions of the image (true pixels)
    const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
    // Size of the canvas viewport container (drives rect computation)
    const [containerSize, setContainerSize] = useState<{ w: number; h: number } | null>(null);

    // Zoom: "fit" tracks the container (recomputes on resize); a number is
    // an explicit user-chosen scale (1 = natural pixel size = "100%").
    const [zoom, setZoom] = useState<"fit" | number>("fit");

    // Pan: screen-space (CSS pixel) offset added on top of the centered
    // "contain"/zoom rect — middle-drag (any tool) or left-drag (Pan tool)
    // in the container below, or Blender-style scroll-to-zoom keeping the
    // point under the cursor fixed. Reset on Fit and on image change.
    const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

    // Brush/Eraser/Select circle radius, adjustable from ContextOptionsBar —
    // shared across the three since they're all "paint a circle" tools.
    const [toolRadius, setToolRadius] = useState(16);

    // View mode toggle (mockup 2D's "VIEW" control, extended): three states
    // — Original (the plain grayscale, layers hidden), Result (the
    // composite, the default), Split (both side by side). Modeled on
    // Blender's viewport shading toggle (Solid/Material Preview/Rendered):
    // instant, non-destructive, always one click or one key away, and
    // never confusable with an actual commit — Bake is the only operation
    // here that permanently changes anything, this just changes what you're
    // looking at. `cycleViewMode` (exposed below) is the Tab-key shortcut's
    // target, same "Blender key" the user asked for. A draggable divider
    // was tried first for the side-by-side layout and made the canvas
    // impossible to pan (the handle ate the drag gesture) — explicit
    // buttons reusing Compare mode's pane layout instead.
    const [viewMode, setViewMode] = useState<ViewMode>("result");
    // toDataURL() on a full-resolution canvas isn't free — computed by a
    // dedicated effect gated on isSplitView below, NOT on every layer edit,
    // so painting a brush stroke never pays for it while the toggle is off.
    const [splitCompositeUrl, setSplitCompositeUrl] = useState<string | undefined>(undefined);

    // Fase C (docs/roadmap.md, diferenciador-âncora 1): which backend
    // answers "select" marker queries, and the two backends' last results —
    // kept as separate slots (not one shared `overlaySrc`) so Compare mode
    // can show both at once, and so switching Higra↔SAM doesn't lose the
    // other method's last result.
    const [segMethod, setSegMethod] = useState<SegMethod>("higra");
    const [higraOverlaySrc, setHigraOverlaySrc] = useState<string | undefined>(undefined);
    const [samOverlaySrc, setSamOverlaySrc] = useState<string | undefined>(undefined);
    // SAM's ranked candidate set (single-method SAM only, never Compare —
    // see runSamMultiSegmentation) and which one is picked. Switching the
    // index re-tints from the already-decoded masks (below) with no second
    // backend call — that's the entire point of asking for all 3 up front
    // instead of one.
    const [samCandidates, setSamCandidates] = useState<{ masks: Uint8ClampedArray[]; scores: number[] } | null>(null);
    const [samCandidateIndex, setSamCandidateIndex] = useState(0);
    // Per-method status text for Compare mode's pane labels ("Running…", or
    // an error message) — the single-method view uses the segError banner
    // below instead.
    const [segStatus, setSegStatus] = useState<{ higra?: string; sam?: string }>({});
    // Real, client-measured elapsed time for each backend's last successful
    // call — shown in Compare mode's pane labels (mockup 2D). Not a stand-in
    // for the mockup's fabricated IoU/aggregate-benchmark numbers (see the
    // redesign plan's scope cuts) — this is just wall-clock time around a
    // call this component already makes.
    const [segElapsedMs, setSegElapsedMs] = useState<{ higra?: number; sam?: number }>({});
    // When each backend's in-flight call started, so the status bar can count
    // up while it runs. A SAM2 call used to sit for seconds (tens, the first
    // time, while the model loaded) behind a 6 px pulsing dot — easy to read
    // as "nothing is happening". A number that moves is not.
    const [segStartedAt, setSegStartedAt] = useState<{ higra?: number; sam?: number }>({});
    const [statusNow, setStatusNow] = useState(() => performance.now());
    // SAM2's worker has loaded the model (a warm-up or any call came back).
    // Until then, a running call is mostly the ~20 s model load, and the
    // status bar says so instead of "Segmenting".
    const [samReady, setSamReady] = useState(false);
    const [samWarming, setSamWarming] = useState(false);
    // The candidate currently kept, read when the NEXT call goes out: the
    // worker feeds that candidate back to SAM so the correction refines it.
    // A ref, because the call is made from a debounced callback that would
    // otherwise see a stale index.
    const samChoiceRef = useRef(0);

    // Auto Segment tool: Higra hierarchy cut at this granularity (Fase C
    // item 12 — the hierarchy level slider), shown as region boundaries.
    // ~80 pieces by default: on the corpus that is where a click lands on one
    // object or one patch of paint (largest piece 2-7% of the canvas), so the
    // painting opens already divided into things to choose from.
    const [numRegions, setNumRegions] = useState(80);
    const [hierarchyOverlaySrc, setHierarchyOverlaySrc] = useState<string | undefined>(undefined);
    const [hierarchyStatus, setHierarchyStatus] = useState<string | null>(null);
    // The current cut, indexed (see buildRegionIndex) so both hover and click
    // can be answered locally — no round trip to Python, and no full-image
    // scan on the pointer path.
    const regionIndexRef = useRef<RegionIndex | null>(null);
    const [hierarchyPick, setHierarchyPick] = useState<Uint8ClampedArray | null>(null);
    // Auto Segment's other source of pieces: names typed by the person
    // (ContextOptionsBar's "By names"). The pieces land in the same index as
    // a hierarchy cut, so picking works the same; only where they come from
    // differs. `namesPieces` is the count of the cut on screen (null = none
    // yet), `namesMissing` the names that found nothing.
    const [autoSegMode, setAutoSegMode] = useState<AutoSegMode>("granularity");
    const [namesText, setNamesText] = useState("");
    const [namesPieces, setNamesPieces] = useState<number | null>(null);
    const [namesMissing, setNamesMissing] = useState<string[]>([]);
    // Shift (or Ctrl/Cmd) held: a click ADDS the piece to the selection
    // instead of replacing it, so an area made of several pieces is a few clicks rather
    // than a dead end. PointerPaintLayer reports positions only, so the key
    // is tracked here.
    const shiftHeldRef = useRef(false);
    // Pieces in the current pick (Shift-click adds one), for the layer's
    // provenance line.
    const pickedPiecesRef = useRef(0);
    // The labels picked, in click order: area 1, 2, 3... for the assistant
    // and for the numbers drawn on the canvas.
    const [pickedLabels, setPickedLabels] = useState<number[]>([]);
    useEffect(() => {
        const track = (e: KeyboardEvent) => { shiftHeldRef.current = e.shiftKey || e.ctrlKey || e.metaKey; };
        const release = () => { shiftHeldRef.current = false; };
        window.addEventListener("keydown", track);
        window.addEventListener("keyup", track);
        window.addEventListener("blur", release);
        return () => {
            window.removeEventListener("keydown", track);
            window.removeEventListener("keyup", track);
            window.removeEventListener("blur", release);
        };
    }, []);

    // Magnetic Lasso (utils/magneticLasso.ts) — entirely client-side, no
    // backend call at all. `gradientField` is the expensive-ish part (one
    // Sobel pass over the whole image), computed lazily below the very
    // first time the tool is used on a given image rather than on every
    // image load, so opening an image and never touching this tool costs
    // nothing. `lassoMask` is the last CLOSED loop, rasterized — same role
    // `hierarchyPick` plays for Auto Segment. `lassoResetToken` forces
    // MagneticLassoOverlay to remount (via its `key`) and drop whatever
    // in-progress anchors it has, since that draft state lives inside the
    // overlay itself, not here — see its own header comment.
    const [gradientField, setGradientField] = useState<GradientField | null>(null);
    const [lassoMask, setLassoMask] = useState<Uint8ClampedArray | null>(null);
    const [lassoWidth, setLassoWidth] = useState(12);
    const [lassoContrast, setLassoContrast] = useState(50); // 0-100 UI scale
    const [lassoResetToken, setLassoResetToken] = useState(0);

    // Last segmentation error, shown as a banner (console-only errors are
    // invisible to anyone not running with devtools open). Used by the
    // single-method Select view and by Auto Segment; Compare mode shows
    // per-pane status (segStatus) instead.
    const [segError, setSegError] = useState<string | null>(null);
    const errorTimeoutRef = useRef<number | null>(null);

    // When the image loads, capture its natural pixel dimensions AND its
    // raw pixel data (imageData.src is always a data: URL — see
    // docs/architecture.md — so this never hits a tainted-canvas error).
    const handleImgLoad = () => {
        const el = imgRef.current;
        if (!el) return;
        const w = el.naturalWidth, h = el.naturalHeight;
        setNat({ w, h });
        const off = document.createElement("canvas");
        off.width = w; off.height = h;
        const ctx = off.getContext("2d")!;
        ctx.drawImage(el, 0, 0, w, h);
        baseImageDataRef.current = ctx.getImageData(0, 0, w, h);
    };

    // Lazy: only pays for the Sobel pass (see utils/magneticLasso.ts) the
    // first time the Lasso tool is actually selected on this image, not on
    // every image load — opening an image and never touching this tool
    // costs nothing. Reset to null whenever the image changes (see the
    // per-image reset effect below), so switching images recomputes it
    // fresh instead of tracing edges from the previous painting.
    useEffect(() => {
        if (tool !== "lasso" || !nat || gradientField) return;
        const base = baseImageDataRef.current;
        if (!base) return;
        setGradientField(computeGradientField(base.data, nat.w, nat.h));
    }, [tool, nat, gradientField]);

    // Track the frame container's size — this, plus `nat`, is all
    // getContainedRect()/getScaledRect() need. Watching the container (not
    // the <img>) avoids any ambiguity from replaced-element/object-fit CSS.
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            setContainerSize({ w: width, h: height });
        });
        ro.observe(el);
        const box = el.getBoundingClientRect();
        setContainerSize({ w: box.width, h: box.height });
        return () => ro.disconnect();
    }, []);

    const containScale = useMemo(
        () => (nat && containerSize ? fitWithPadding(containerSize.w, containerSize.h, nat.w, nat.h, CANVAS_PAD) : 0),
        [nat, containerSize]
    );
    const scale = zoom === "fit" ? containScale : zoom;
    const zoomPct = Math.round(scale * 100);

    // Single source of truth for where the image is drawn inside the frame.
    // Zero rect (not null) while nat/containerSize are still unknown, so the
    // <img> below stays mounted (0×0, invisible) — its onLoad still fires
    // and is what populates `nat` in the first place; gating the <img> on a
    // non-null rect here would deadlock (rect needs nat, nat needs onLoad,
    // onLoad needs the <img> to be mounted). `panOffset` shifts this rect in
    // screen space without touching the underlying scale.
    const rect = useMemo(() => {
        if (!nat || !containerSize || scale <= 0) return ZERO_RECT;
        const base = getScaledRect(containerSize.w, containerSize.h, nat.w, nat.h, scale);
        return { ...base, x: base.x + panOffset.x, y: base.y + panOffset.y };
    }, [nat, containerSize, scale, panOffset]);

    function zoomTo(next: number) {
        setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
    }

    function zoomFit() {
        setZoom("fit");
        setPanOffset({ x: 0, y: 0 });
    }

    // Latest geometry/zoom state, read by the wheel listener below — kept in
    // a ref (rather than in the effect's dependency array) so the native
    // listener is attached once instead of re-subscribing on every pan/zoom
    // tick.
    const wheelStateRef = useRef({ nat, containerSize, zoom, containScale, rect });
    useEffect(() => {
        wheelStateRef.current = { nat, containerSize, zoom, containScale, rect };
    });

    // Scroll = zoom, from any tool, zooming toward the cursor (Blender-style
    // — see docs/roadmap.md Fase A). Attached as a native listener with
    // { passive: false } because the point is to preventDefault() the
    // browser's page-zoom/scroll, which a React onWheel prop can't reliably
    // do if the event is treated as passive.
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        function onWheel(e: WheelEvent) {
            const { nat, containerSize, zoom, containScale, rect } = wheelStateRef.current;
            if (!nat || !containerSize) return;
            const currentScale = zoom === "fit" ? containScale : zoom;
            if (currentScale <= 0 || rect.width <= 0 || rect.height <= 0) return;
            e.preventDefault();
            const box = el!.getBoundingClientRect();
            const px = e.clientX - box.left;
            const py = e.clientY - box.top;
            const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
            const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentScale * factor));
            // Keep the natural-image point under the cursor fixed on screen:
            // find it as a fraction of the current rect, then solve for the
            // pan offset that puts it back under (px, py) at the new scale.
            const fracX = (px - rect.x) / rect.width;
            const fracY = (py - rect.y) / rect.height;
            const newBase = getScaledRect(containerSize.w, containerSize.h, nat.w, nat.h, nextScale);
            const newPanOffset = clampPanOffset(
                {
                    x: px - newBase.x - fracX * newBase.width,
                    y: py - newBase.y - fracY * newBase.height,
                },
                newBase,
                containerSize
            );
            // This listener is attached via addEventListener, not React's
            // synthetic event system, so a fast scroll/trackpad gesture can
            // dispatch several more "wheel" events before React re-renders
            // and the effect below refreshes wheelStateRef — each of those
            // would otherwise redo this same zoom-to-cursor math against the
            // SAME stale `rect`/`zoom` this call started from, compounding
            // into visible drift the more/faster you scroll. Updating the
            // ref synchronously here, not just via the effect, keeps
            // back-to-back events within one frame consistent.
            wheelStateRef.current = {
                nat,
                containerSize,
                zoom: nextScale,
                containScale,
                rect: { ...newBase, x: newBase.x + newPanOffset.x, y: newBase.y + newPanOffset.y },
            };
            setPanOffset(newPanOffset);
            setZoom(nextScale);
        }
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, []);

    // Middle-drag (any tool) or left-drag (Pan tool) translates panOffset.
    // Pointer capture is taken on the container itself so the drag keeps
    // tracking even if the cursor leaves the element mid-gesture.
    const panDragRef = useRef<{ startX: number; startY: number; origin: { x: number; y: number } } | null>(null);
    const [isPanning, setIsPanning] = useState(false);

    // Zoom toward a point in the container, keeping whatever is under it fixed.
    // Same math the wheel handler uses; factored out so the Zoom TOOL can use
    // it too — clicking with that tool selected used to do nothing at all,
    // which left it a button that only changed the context bar's label.
    function zoomAtPoint(px: number, py: number, factor: number) {
        if (!nat || !containerSize || scale <= 0 || rect.width <= 0) return;
        const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale * factor));
        const fracX = (px - rect.x) / rect.width;
        const fracY = (py - rect.y) / rect.height;
        const newBase = getScaledRect(containerSize.w, containerSize.h, nat.w, nat.h, nextScale);
        setPanOffset(
            clampPanOffset(
                { x: px - newBase.x - fracX * newBase.width, y: py - newBase.y - fracY * newBase.height },
                newBase,
                containerSize
            )
        );
        setZoom(nextScale);
    }

    function handleContainerPointerDown(e: React.PointerEvent<HTMLDivElement>) {
        // Zoom tool: left click in, right click (or alt-click) out — the
        // convention every other editor uses.
        if (tool === "zoom" && (e.button === 0 || e.button === 2)) {
            e.preventDefault();
            const box = e.currentTarget.getBoundingClientRect();
            const out = e.button === 2 || e.altKey;
            zoomAtPoint(e.clientX - box.left, e.clientY - box.top, out ? 1 / ZOOM_STEP : ZOOM_STEP);
            return;
        }
        if (e.button !== 1 && !(e.button === 0 && tool === "pan")) return;
        e.preventDefault();
        panDragRef.current = { startX: e.clientX, startY: e.clientY, origin: panOffset };
        setIsPanning(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    }

    function handleContainerPointerMove(e: React.PointerEvent<HTMLDivElement>) {
        if (!panDragRef.current || !nat || !containerSize || scale <= 0) return;
        e.preventDefault();
        const { startX, startY, origin } = panDragRef.current;
        const base = getScaledRect(containerSize.w, containerSize.h, nat.w, nat.h, scale);
        setPanOffset(
            clampPanOffset(
                { x: origin.x + (e.clientX - startX), y: origin.y + (e.clientY - startY) },
                base,
                containerSize
            )
        );
    }

    function handleContainerPointerUp() {
        panDragRef.current = null;
        setIsPanning(false);
    }

    // Initialize brush only after we know the natural size
    const { mask, paint, clear } = useBrush(nat?.w ?? 0, nat?.h ?? 0, onMaskChanged);

    // How many marker STROKES are behind the current selection, split by
    // kind — the inspector reports "3 foreground · 2 background", which is
    // the number a user can actually recognise as their own work. Counted
    // here rather than derived from the mask because the mask cannot tell
    // one long drag from thirty pointer events: a stroke begins exactly when
    // paint() is called with no previous point.
    const [markers, setMarkers] = useState<{ fg: number; bg: number }>({ fg: 0, bg: 0 });

    function paintCounted(x: number, y: number, value: 1 | 2, radius?: number, prev?: { x: number; y: number }) {
        if (!prev) {
            setMarkers((m) => (value === 1 ? { ...m, fg: m.fg + 1 } : { ...m, bg: m.bg + 1 }));
        }
        paint(x, y, value, radius, prev);
    }

    // Token for the copy of the base image the main process holds on disk (see
    // preload.cjs). Registered lazily on first use rather than eagerly on image
    // load, so opening an image the user never segments costs nothing.
    const imageIdRef = useRef<string | null>(null);
    const registerPromiseRef = useRef<Promise<string> | null>(null);

    function ensureRegisteredImage(): Promise<string> {
        if (imageIdRef.current) return Promise.resolve(imageIdRef.current);
        if (!registerPromiseRef.current) {
            registerPromiseRef.current = registerImage(imageData.src, null)
                .then((id) => {
                    imageIdRef.current = id;
                    return id;
                })
                .finally(() => {
                    registerPromiseRef.current = null;
                });
        }
        return registerPromiseRef.current;
    }

    // Runs `call` against the registered image, re-registering once if the main
    // process no longer has it (app restarted mid-session, temp dir swept).
    async function withRegisteredImage<T>(call: (imageId: string) => Promise<T>): Promise<T> {
        const id = await ensureRegisteredImage();
        try {
            return await call(id);
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (!msg.includes("IMAGE_NOT_REGISTERED")) throw err;
            imageIdRef.current = null;
            return call(await ensureRegisteredImage());
        }
    }

    // Debounce guard
    const debounceRef = useRef<number | null>(null);
    function onMaskChanged(currentMask: Uint8ClampedArray) {
        if (!nat) return;
        if (debounceRef.current) window.clearTimeout(debounceRef.current);
        debounceRef.current = window.setTimeout(() => {
            const markerDataUrl = maskToPNG(currentMask, nat.w, nat.h);
            // One sequence number per batch, so in Compare mode the two
            // backends are judged against the same generation of markers.
            const seq = ++seedSeqRef.current;
            if (segMethod === "compare") {
                runSeededSegmentation("higra", markerDataUrl, seq);
                runSeededSegmentation("sam", markerDataUrl, seq);
            } else if (segMethod === "sam") {
                // Single-method SAM gets the ranked candidate set, not one
                // collapsed mask — see runSamMultiSegmentation. Compare mode
                // above deliberately keeps the plain single-mask call: it is
                // laying SAM's result next to Higra's, not offering a pick.
                runSamMultiSegmentation(markerDataUrl, seq);
            } else {
                runSeededSegmentation("higra", markerDataUrl, seq);
            }
        }, DEBOUNCE_MS);
    }

    // Monotonic counter identifying the newest marker state a request was made
    // for. Calls cannot be cancelled (they are a subprocess behind IPC), but a
    // response for anything but the newest generation can be dropped — without
    // this, two overlapping runs resolve in whatever order they finish and an
    // OLDER result can overwrite a newer one on screen.
    const seedSeqRef = useRef(0);

    // Runs one backend and stores its result in its own slot — separate
    // per-method try/catch so, in Compare mode, one backend failing (SAM
    // needing Hub access it doesn't have, say) doesn't hide the other's
    // result.
    async function runSeededSegmentation(method: "higra" | "sam", markerDataUrl: string, seq: number) {
        setSegStatus((s) => ({ ...s, [method]: "Running…" }));
        const startedAt = performance.now();
        setSegStartedAt((s) => ({ ...s, [method]: startedAt }));
        try {
            const outDataUrl = await withRegisteredImage((id) => runSegmentation(id, markerDataUrl, method));
            if (method === "sam") setSamReady(true);
            if (seq !== seedSeqRef.current) return; // superseded while we waited
            if (method === "higra") setHigraOverlaySrc(outDataUrl); else setSamOverlaySrc(outDataUrl);
            setSegStatus((s) => ({ ...s, [method]: undefined }));
            setSegElapsedMs((s) => ({ ...s, [method]: Math.round(performance.now() - startedAt) }));
            setSegError(null);
        } catch (err) {
            if (seq !== seedSeqRef.current) return;
            console.error(`Erro em runSegmentation (${method}):`, err);
            const msg = err instanceof Error ? err.message : String(err);
            setSegStatus((s) => ({ ...s, [method]: msg }));
            if (segMethod !== "compare") showSegError(err);
        }
    }

    // Re-run against the current markers whenever the method changes, so
    // switching Higra↔SAM (or into Compare) with an existing selection
    // doesn't leave a stale/missing result on screen.
    useEffect(() => {
        // Leaving single-method SAM behind (into Compare, or into Higra)
        // drops its candidate set — Compare's own sam call below repopulates
        // samOverlaySrc directly, and the derive-effect below only writes to
        // it while segMethod is still "sam", so a stale samCandidates here
        // would otherwise just sit inert until the user switches back.
        if (segMethod !== "sam") setSamCandidates(null);
        if (mask.some((v) => v === 1)) {
            onMaskChanged(mask);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [segMethod]);

    async function runSamMultiSegmentation(markerDataUrl: string, seq: number) {
        setSegStatus((s) => ({ ...s, sam: "Running…" }));
        const startedAt = performance.now();
        setSegStartedAt((s) => ({ ...s, sam: startedAt }));
        const choice = samChoiceRef.current;
        try {
            const { overlay, scores } = await withRegisteredImage((id) => runSegmentationMulti(id, markerDataUrl, choice));
            setSamReady(true);
            if (seq !== seedSeqRef.current || !nat) return; // superseded while we waited
            const masks = await decodeMultiMask(overlay, nat.w, nat.h);
            if (seq !== seedSeqRef.current) return; // superseded during the decode too
            setSamCandidates({ masks, scores });
            setSamCandidateIndex(0); // SAM's own top pick, same as single-mask mode would show
            setSegStatus((s) => ({ ...s, sam: undefined }));
            setSegElapsedMs((s) => ({ ...s, sam: Math.round(performance.now() - startedAt) }));
            setSegError(null);
        } catch (err) {
            if (seq !== seedSeqRef.current) return;
            console.error("Erro em runSegmentationMulti:", err);
            const msg = err instanceof Error ? err.message : String(err);
            setSegStatus((s) => ({ ...s, sam: msg }));
            showSegError(err);
        }
    }

    // Re-tints samOverlaySrc from the already-decoded candidate masks when
    // either the set or the pick changes — no backend call, just a canvas
    // pass. Guarded on segMethod === "sam" so Compare mode's own sam call
    // (which writes samOverlaySrc directly, from the backend's single-mask
    // overlay) is never clobbered by a stale candidate set left over from a
    // previous single-method SAM session.
    useEffect(() => {
        if (segMethod !== "sam" || !samCandidates || !nat) return;
        const mask = samCandidates.masks[samCandidateIndex];
        if (!mask) return;
        setSamOverlaySrc(tintMaskToOverlayDataUrl(mask, nat.w, nat.h));
    }, [segMethod, samCandidates, samCandidateIndex, nat]);

    // Auto Segment: cut the Higra hierarchy at `numRegions` (Fase C item
    // 12). Re-runs when the tool becomes active, the slider moves, or the
    // image changes.
    const hierarchyDebounceRef = useRef<number | null>(null);
    const hierarchySeqRef = useRef(0);
    useEffect(() => {
        if (tool !== "autoSegment" || !nat || autoSegMode !== "granularity") return;
        if (hierarchyDebounceRef.current) window.clearTimeout(hierarchyDebounceRef.current);
        // A full hierarchy rebuild is ~11s on a 1399x2000 painting, far more
        // than a seeded call, so the slider gets a longer settle time than
        // DEBOUNCE_MS — otherwise a single drag across the slider queues a
        // dozen of them.
        hierarchyDebounceRef.current = window.setTimeout(async () => {
            const seq = ++hierarchySeqRef.current;
            setHierarchyStatus("Building hierarchy…");
            try {
                const { overlay, labels } = await withRegisteredImage((id) =>
                    runHierarchySegmentation(id, numRegions)
                );
                if (seq !== hierarchySeqRef.current) return;
                setHierarchyOverlaySrc(overlay);
                regionIndexRef.current = buildRegionIndex(await decodeLabelMap(labels, nat.w, nat.h));
                setHierarchyStatus(null);
                setSegError(null);
            } catch (err) {
                if (seq !== hierarchySeqRef.current) return;
                console.error("Erro em runHierarchySegmentation:", err);
                setHierarchyStatus(null);
                showSegError(err);
            }
        }, HIERARCHY_DEBOUNCE_MS);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tool, numRegions, nat, imageData.src, autoSegMode]);

    // Switching the source of pieces drops the cut on screen: pieces from
    // two sources never mix in one index. Going back to Granularity re-runs
    // the cut through the effect above.
    function changeAutoSegMode(mode: AutoSegMode) {
        if (mode === autoSegMode) return;
        hierarchySeqRef.current++; // anything still in flight belongs to the other mode
        setAutoSegMode(mode);
        setHierarchyOverlaySrc(undefined);
        setHierarchyPick(null);
        setHierarchyStatus(null);
        clearHierarchyHover();
        regionIndexRef.current = null;
        setNamesPieces(null);
        setNamesMissing([]);
    }

    // "By names": the typed list, split on commas/semicolons/new lines.
    async function proposeByNames(override?: string) {
        if (!nat) return;
        const names = [...new Set((override ?? namesText).split(/[,;\n]/).map((n) => n.trim()).filter(Boolean))];
        if (!names.length) return;
        const seq = ++hierarchySeqRef.current;
        setHierarchyStatus(`Finding ${names.length} name${names.length === 1 ? "" : "s"}…`);
        setHierarchyPick(null);
        try {
            const res = await withRegisteredImage((id) => runNamesSegmentation(id, names));
            if (seq !== hierarchySeqRef.current) return;
            setHierarchyOverlaySrc(res.overlay);
            regionIndexRef.current = buildRegionIndex(await decodeLabelMap(res.labels, nat.w, nat.h));
            setNamesPieces(res.pieces);
            setNamesMissing(names.filter((n) => !res.found[n]));
            setHierarchyStatus(null);
            setSegError(null);
        } catch (err) {
            if (seq !== hierarchySeqRef.current) return;
            console.error("Erro em runNamesSegmentation:", err);
            setHierarchyStatus(null);
            showSegError(err);
        }
    }

    // Clicking a region in the Auto Segment view selects it. The label map is
    // already decoded in the renderer, so this is a local array scan (~20ms on
    // 2.8M pixels) rather than another trip through Python — which is what
    // made the tool a dead end before: it could draw the hierarchy but had no
    // way to turn any of it into a layer.
    function handleHierarchyPick(x: number, y: number) {
        const index = regionIndexRef.current;
        if (!index || !nat) return;
        const label = index.labels[y * nat.w + x];
        const alpha = regionMask(index, label);
        if (!alpha) return;
        if (shiftHeldRef.current) {
            // A drag across a piece fires many times: count it once.
            if (pickedLabels.includes(label)) return;
            setPickedLabels((prev) => (prev.includes(label) ? prev : [...prev, label]));
            pickedPiecesRef.current += 1;
            setHierarchyPick((prev) => {
                if (!prev || prev.length !== alpha.length) return alpha;
                const sum = prev.slice();
                for (let i = 0; i < alpha.length; i++) if (alpha[i]) sum[i] = 255;
                return sum;
            });
        } else {
            pickedPiecesRef.current = 1;
            setPickedLabels([label]);
            setHierarchyPick(alpha);
        }
    }

    // Hovering a region tints it. This is what makes neutral boundaries
    // workable: the hierarchy used to be drawn in ochre over the entire
    // painting, so the algorithm was visually louder than the work it was
    // analysing — the exact inverse of the hierarchy this app is for. The
    // partition now sits in a quiet grey and pigment appears only under the
    // cursor and on the region actually picked.
    //
    // Rebuilt only when the label under the cursor CHANGES — and the rebuild
    // itself is now O(region), not O(image), because the cut is indexed when
    // it is decoded (see buildRegionIndex). Both halves matter: the guard
    // keeps the common pointermove free, the index keeps the uncommon one
    // inside a frame.
    const hoveredLabelRef = useRef<number | null>(null);
    const [hierarchyHover, setHierarchyHover] = useState<Uint8ClampedArray | null>(null);

    function handleHierarchyHover(x: number, y: number) {
        const index = regionIndexRef.current;
        if (!index || !nat) return;
        const wanted = index.labels[y * nat.w + x];
        if (hoveredLabelRef.current === wanted) return;
        hoveredLabelRef.current = wanted;
        setHierarchyHover(regionMask(index, wanted));
    }

    function clearHierarchyHover() {
        hoveredLabelRef.current = null;
        setHierarchyHover(null);
    }

    function showSegError(err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setSegError(msg);
        if (errorTimeoutRef.current) window.clearTimeout(errorTimeoutRef.current);
        errorTimeoutRef.current = window.setTimeout(() => setSegError(null), 8000);
    }

    function handleClear() {
        setHierarchyPick(null);
        setLassoMask(null);
        setLassoResetToken((t) => t + 1); // drops MagneticLassoOverlay's own in-progress anchors, if any
        clearHierarchyHover();
        setMarkers({ fg: 0, bg: 0 });
        clear();
        // clear() runs useBrush's onChange callback (onMaskChanged) with the
        // now-empty mask, which schedules a fresh debounced segmentation
        // call — pointless (there's nothing left to segment) and actively
        // harmful: ~120ms later it lands and repopulates
        // higraOverlaySrc/samOverlaySrc, undoing the setUndefined calls
        // below. Confirmed via a headless-browser repro: right after "Add
        // Layer" (which calls this), the segmentation-preview <img> was
        // still in the DOM — this is why. Cancel that pending call so
        // clearing actually clears.
        if (debounceRef.current) window.clearTimeout(debounceRef.current);
        setHigraOverlaySrc(undefined);
        setSamOverlaySrc(undefined);
        setSamCandidates(null);
        setSegStatus({});
    }

    // The result "Add Layer" commits for the current single-method view —
    // Compare mode has no single result to commit (see canAddLayer below,
    // which requires segMethod !== "compare").
    const activeOverlaySrc = segMethod === "sam" ? samOverlaySrc : higraOverlaySrc;

    // The current selection as an alpha mask, decoded when the result
    // ARRIVES rather than when the user commits it. Two things needed this:
    // the inspector's SELECTION block shows a real measured pixel count (no
    // estimates anywhere in this app), and "Create layer" is now an instant
    // click instead of one that decodes a full-resolution PNG first. The
    // decode is ~50ms against a segmentation call that costs seconds, so it
    // is free in practice — and it happens once per result instead of once
    // per commit.
    const selectionAlphaRef = useRef<Uint8ClampedArray | null>(null);
    // Where Auto Segment's pieces came from, as the inspector and the layer's
    // provenance line name it.
    const autoSegLabel = autoSegMode === "names" ? "By names" : "Higra";
    const [selectionInfo, setSelectionInfo] = useState<SelectionInfo | null>(null);
    // The same mask as state, for SelectionOutline to draw. The ref stays the
    // one "Create layer" reads, so committing never waits on a render.
    const [selectionAlpha, setSelectionAlpha] = useState<Uint8ClampedArray | null>(null);

    useEffect(() => {
        let cancelled = false;
        function noSelection() {
            selectionAlphaRef.current = null;
            setSelectionAlpha(null);
            setSelectionInfo(null);
        }
        function measure(alpha: Uint8ClampedArray, source: SelectionInfo["source"], w: number, h: number) {
            let count = 0;
            for (let i = 0; i < alpha.length; i++) if (alpha[i]) count++;
            if (count === 0) { noSelection(); return; }
            selectionAlphaRef.current = alpha;
            setSelectionAlpha(alpha);
            setSelectionInfo({
                source,
                pixels: count,
                fraction: count / (w * h),
                // Auto Segment and Lasso have no markers — a region pick or
                // a closed loop is the whole gesture, so reporting "0
                // foreground" would be noise.
                markers: source === "select" ? markers : null,
                method: source === "autoSegment" ? autoSegLabel : source === "lasso" ? "Magnetic Lasso" : segMethod === "sam" ? "SAM2" : "Higra",
                areaCount: source === "autoSegment" ? Math.max(1, pickedLabels.length) : 1,
            });
        }

        if (!nat) { noSelection(); return; }

        if (tool === "autoSegment") {
            if (!hierarchyPick) { noSelection(); return; }
            measure(hierarchyPick, "autoSegment", nat.w, nat.h);
            return;
        }
        if (tool === "lasso") {
            if (!lassoMask) { noSelection(); return; }
            measure(lassoMask, "lasso", nat.w, nat.h);
            return;
        }
        // Compare mode deliberately has no single committable result — it
        // is showing two of them.
        if (!activeOverlaySrc || segMethod === "compare") {
            noSelection();
            return;
        }
        dataUrlToAlphaMask(activeOverlaySrc, nat.w, nat.h)
            .then((alpha) => { if (!cancelled) measure(alpha, "select", nat.w, nat.h); })
            .catch(() => {
                if (!cancelled) noSelection();
            });
        return () => { cancelled = true; };
    }, [tool, activeOverlaySrc, hierarchyPick, lassoMask, nat, segMethod, markers, autoSegLabel, pickedLabels]);

    function handleAddLayer() {
        // Auto Segment commits the picked hierarchy region; Select commits
        // the seeded result. Both are already the same thing by this point —
        // an alpha mask measured by the effect above.
        const alpha = selectionAlphaRef.current;
        if (!alpha) return;
        onCommitSelection(alpha, tool === "autoSegment"
            ? { method: autoSegLabel, origin: "region", marks: Math.max(1, pickedPiecesRef.current) }
            : tool === "lasso"
            ? { method: "Magnetic Lasso", origin: "region", marks: 1 }
            : {
                method: segMethod === "sam" ? "SAM2" : "Higra",
                origin: "markers",
                marks: markers.fg + markers.bg,
            });
        if (tool === "autoSegment") {
            setHierarchyPick(null);
            return;
        }
        if (tool === "lasso") {
            setLassoMask(null);
            setLassoResetToken((t) => t + 1);
            return;
        }
        // Reset the marker mask + both methods' overlays right after
        // committing — without this, the OLD markers were still there
        // (paint() is additive/copy-on-write, it never clears on its
        // own), so starting a second selection without manually
        // clicking Clear first would merge the new FG/BG marks into the
        // old ones and the resulting layer would just re-select the
        // same combined region instead of the new one alone.
        handleClear();
    }

    // Recompute the composited (base + visible layers) canvas whenever the
    // layer list changes or the base image (re)loads. Always starts from
    // baseImageDataRef — never from a previous composite — so toggling a
    // layer off is exact, not a lossy re-blend.
    useEffect(() => {
        const canvas = compositeCanvasRef.current;
        const base = baseImageDataRef.current;
        if (!canvas || !base || !nat) return;
        canvas.width = nat.w;
        canvas.height = nat.h;
        const ctx = canvas.getContext("2d")!;

        const visible = layers.filter(l => l.visible);
        if (visible.length === 0) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            return;
        }
        let pixels: Uint8ClampedArray = base.data;
        for (const layer of visible) {
            pixels = recolorRegion(pixels, layer.maskAlpha, {
                width: nat.w,
                height: nat.h,
                targetColorHex: layer.color,
                intensity: layer.intensity,
                method: layer.method ?? "hueShift",
                ramp: layer.method === "valueRamp"
                    ? { lowlight: layer.rampLowlight ?? DEFAULT_RAMP_LOWLIGHT, main: layer.color, highlight: layer.rampHighlight ?? DEFAULT_RAMP_HIGHLIGHT }
                    : undefined,
                gradient: layer.method === "valueRamp" && layer.gradientTo
                    ? { to: layer.gradientTo, direction: layer.gradientDirection ?? "down" }
                    : undefined,
            });
        }
        // createImageData (not `new ImageData(pixels, ...)`) sidesteps a TS
        // typed-array generic mismatch (Uint8ClampedArray<ArrayBufferLike>
        // from recolorRegion's copy vs. the stricter ImageDataArray type) —
        // .set() copies the values regardless of the source's exact type.
        const outImageData = ctx.createImageData(nat.w, nat.h);
        outImageData.data.set(pixels);
        ctx.putImageData(outImageData, 0, 0);
    }, [layers, nat, imageData.src]);

    // Split view's right pane needs the composite as an <img> src (it's its
    // own RecolorCanvas instance, not the compositeCanvasRef canvas itself).
    // Gated on viewMode actually being "split", and skipped in Compare mode
    // (that already owns the split-pane layout for Higra-vs-SAM) — so a
    // brush stroke's rapid-fire layer updates never pay for a full-image
    // toDataURL() while nobody's looking at this pane.
    useEffect(() => {
        if (viewMode !== "split" || (tool === "select" && segMethod === "compare")) return;
        if (!layers.some(l => l.visible)) return;
        const canvas = compositeCanvasRef.current;
        if (!canvas) return;
        setSplitCompositeUrl(canvas.toDataURL("image/png"));
    }, [viewMode, layers, nat, tool, segMethod]);

    useImperativeHandle(ref, () => ({
        getCompositeDataUrl: () => {
            if (!nat || !baseImageDataRef.current) return null;
            const hasVisibleLayers = layers.some(l => l.visible);
            if (!hasVisibleLayers) {
                const off = document.createElement("canvas");
                off.width = nat.w; off.height = nat.h;
                off.getContext("2d")!.putImageData(baseImageDataRef.current, 0, 0);
                return off.toDataURL("image/png");
            }
            return compositeCanvasRef.current?.toDataURL("image/png") ?? null;
        },
        clearSelection: handleClear,
        commitSelection: handleAddLayer,
        zoomIn: () => zoomTo((zoom === "fit" ? containScale : zoom) * ZOOM_STEP),
        zoomOut: () => zoomTo((zoom === "fit" ? containScale : zoom) / ZOOM_STEP),
        zoomFit,
        zoom100: () => { setZoom(1); setPanOffset({ x: 0, y: 0 }); },
        cycleViewMode: () => {
            const canCompare = !(tool === "select" && segMethod === "compare") && layers.some(l => l.visible);
            if (!canCompare) return;
            setViewMode((current) => VIEW_MODES[(VIEW_MODES.indexOf(current) + 1) % VIEW_MODES.length]);
        },
        selectSamCandidate: (index) => {
            if (segMethod !== "sam" || !samCandidates || !samCandidates.masks[index]) return;
            setSamCandidateIndex(index);
        },
        getSelectionAreas: () => {
            if (!nat) return [];
            const base = baseImageDataRef.current?.data ?? null;
            const index = regionIndexRef.current;
            if (tool === "autoSegment" && index && pickedLabels.length) {
                const out: (AreaSummary & { alpha: Uint8ClampedArray })[] = [];
                pickedLabels.forEach((label, i) => {
                    const alpha = regionMask(index, label);
                    const s = alpha && summarizeArea(i + 1, alpha, nat.w, nat.h, base);
                    if (alpha && s) out.push({ ...s, alpha });
                });
                return out;
            }
            const alpha = selectionAlphaRef.current;
            const s = alpha && summarizeArea(1, alpha, nat.w, nat.h, base);
            return alpha && s ? [{ ...s, alpha }] : [];
        },
        findByNames: (names) => {
            setNamesText(names);
            if (autoSegMode !== "names") changeAutoSegMode("names");
            void proposeByNames(names);
        },
        getBaseImageData: () => baseImageDataRef.current ?? null,
        // handleClear isn't memoized (same non-issue as useBrush's `clear`
        // below) — omitting it here just means the handle identity updates
        // one render "late" relative to it, which doesn't matter since it's
        // only ever called from a later, unrelated event (a menu click).
        //
        // `tool` and `segMethod` ARE listed, though, and have to be:
        // commitSelection closes over `tool` to decide whether to clear the
        // hierarchy pick or the marker mask afterwards, and cycleViewMode
        // closes over both to decide whether there's anything to compare —
        // either one going stale would run the wrong branch after a
        // tool/method switch that changed nothing else in this list.
        // selectSamCandidate closes over segMethod/samCandidates for the same
        // reason — a stale samCandidates would let a digit press from a
        // PREVIOUS SAM session silently repaint the canvas from data that no
        // longer corresponds to the current markers.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [layers, nat, zoom, containScale, tool, segMethod, samCandidates, pickedLabels, autoSegMode]);

    // Ready only once we have a real (non-zero-area) contained rect
    const ready = useMemo(() => rect.width > 0 && rect.height > 0, [rect]);

    // Auto Segment's two region tints, drawn into their own canvases over
    // the (now neutral) boundary overlay. Same pigment, two strengths, so
    // "the one I am pointing at" and "the one I have chosen" are one visual
    // idea at two volumes rather than two competing colours.
    const hoverCanvasRef = useRegionTint(hierarchyHover, nat, HOVER_ALPHA);
    const pickCanvasRef = useRegionTint(hierarchyPick, nat, PICK_ALPHA);
    useEffect(() => {
        if (!hierarchyPick) setPickedLabels([]);
    }, [hierarchyPick]);
    // Where the numbers go: each picked area's own pixel nearest its centre.
    const areaBadges = useMemo(() => {
        if (!nat) return [];
        // Any other tool: its one selection is area 1.
        if (tool !== "autoSegment") {
            const s = selectionAlpha && summarizeArea(1, selectionAlpha, nat.w, nat.h, null);
            return s ? [s] : [];
        }
        const index = regionIndexRef.current;
        if (!index || pickedLabels.length < 1) return [];
        return pickedLabels.flatMap((label, i) => {
            const alpha = regionMask(index, label);
            const s = alpha && summarizeArea(i + 1, alpha, nat.w, nat.h, null);
            return s ? [s] : [];
        });
    }, [pickedLabels, nat, tool, selectionAlpha]);

    // Clear the pending auto-hide timeout on unmount
    useEffect(() => () => {
        if (errorTimeoutRef.current) window.clearTimeout(errorTimeoutRef.current);
    }, []);

    // RecolorFrame isn't remounted on tab switch (no `key` in App.tsx tying
    // it to the active tab), so without this, switching to a different
    // image would leave the PREVIOUS image's segmentation overlay/marks
    // hanging around — at best a stale preview, at worst lets "Add Layer"
    // commit a mask decoded from one image onto another (wrong content,
    // stretched to fit). Reset per-image state whenever the source changes.
    useEffect(() => {
        setHigraOverlaySrc(undefined);
        setSamOverlaySrc(undefined);
        setHierarchyOverlaySrc(undefined);
        setHierarchyPick(null);
        setHierarchyStatus(null);
        clearHierarchyHover();
        setMarkers({ fg: 0, bg: 0 });
        setLassoMask(null);
        setLassoResetToken((t) => t + 1);
        setGradientField(null); // recomputed lazily for the new image next time Lasso is used
        regionIndexRef.current = null;
        setSegStatus({});
        setSegElapsedMs({});
        setSegError(null);
        setPanOffset({ x: 0, y: 0 });
        // Invalidate both sequence counters so any call still in flight for the
        // PREVIOUS image can't land on this one.
        seedSeqRef.current++;
        hierarchySeqRef.current++;
        // Drop the main process's copy of the old image — Bake changes
        // imageData.src on every flatten, so these would otherwise accumulate
        // for the whole session.
        const staleId = imageIdRef.current;
        imageIdRef.current = null;
        if (staleId) releaseImage(staleId).catch(() => {});
        clear();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [imageData.src]);

    // Same cleanup when the frame goes away entirely (tab closed, app teardown).
    useEffect(() => () => {
        const id = imageIdRef.current;
        if (id) releaseImage(id).catch(() => {});
    }, []);

    // One line of backend state for the status bar. This used to be a card
    // floating over the painting ("Higra: Running…"), i.e. technical state
    // covering the work — a status bar exists precisely so that permanent
    // machine information does not have to sit on top of the document.
    useEffect(() => {
        samChoiceRef.current = samCandidateIndex;
    }, [samCandidateIndex]);

    // Warm SAM2 as soon as it becomes the method, so the model load and the
    // image encoding happen while the user is still aiming. Before, both were
    // paid on the first click — measured, a cold call is ~26 s.
    const usesSam = segMethod === "sam" || segMethod === "compare";
    useEffect(() => {
        if (!usesSam || !nat || samReady) return;
        let cancelled = false;
        setSamWarming(true);
        withRegisteredImage((id) => warmSam(id))
            .then(() => { if (!cancelled) setSamReady(true); })
            .catch(() => {}) // a failed warm-up is not an error; the first call will say why
            .finally(() => { if (!cancelled) setSamWarming(false); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [usesSam, nat, imageData.src]);

    // Same for Higra's persistent worker, once the Select tool is picked (not
    // on image load — registration is deliberately lazy, so opening a
    // painting nobody segments still costs nothing). Once per image.
    // The warm-up also hands back the painting's drawn lines, which is what
    // lets the Select tool say "Black line · click selects the drawing" under
    // the cursor (see BrushOverlay). Tagged with the image they belong to,
    // and decoded at THAT image's size (not `nat`, which can still describe
    // the previous painting for a render), so a switch of painting mid-flight
    // can never lay one painting's lines over another.
    const higraWarmedFor = useRef<string | null>(null);
    const [lineMap, setLineMap] = useState<{ src: string; w: number; h: number; alpha: Uint8ClampedArray } | null>(null);
    useEffect(() => {
        if (tool !== "select" || segMethod === "sam" || !nat) return;
        if (higraWarmedFor.current === imageData.src) return;
        const src = imageData.src;
        higraWarmedFor.current = src;
        withRegisteredImage((id) => warmHigra(id))
            .then(async (linesUrl) => {
                if (!linesUrl) return;
                const size = await getImageNaturalSize(src);
                const alpha = await dataUrlToAlphaMask(linesUrl, size.width, size.height);
                if (higraWarmedFor.current === src) setLineMap({ src, w: size.width, h: size.height, alpha });
            })
            .catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tool, segMethod, nat, imageData.src]);
    // Only Higra turns a click on a line into a selection of the drawing
    // (SAM2 snaps to the areas instead), so only Higra gets the hint.
    const brushLines = segMethod !== "sam" && lineMap && nat && lineMap.src === imageData.src
        && lineMap.w === nat.w && lineMap.h === nat.h ? lineMap.alpha : null;

    // Tick the status bar's elapsed-time counter only while something runs.
    const anyRunning = segStatus.higra === "Running…" || segStatus.sam === "Running…";
    useEffect(() => {
        if (!anyRunning && !samWarming) return;
        const t = window.setInterval(() => setStatusNow(performance.now()), 100);
        return () => window.clearInterval(t);
    }, [anyRunning, samWarming]);

    const secondsSince = (t?: number) => (t === undefined ? "" : ` · ${Math.max(0, (statusNow - t) / 1000).toFixed(1)} s`);

    const statusLine = useMemo<FrameState["status"]>(() => {
        if (tool === "autoSegment") {
            if (hierarchyStatus) return { text: hierarchyStatus, busy: true };
            if (hierarchyOverlaySrc && autoSegMode === "names") return { text: `By names · ${namesPieces ?? 0} pieces`, busy: false };
            if (hierarchyOverlaySrc) return { text: `Higra · ${numRegions} pieces`, busy: false };
            return null;
        }
        if (tool !== "select") return null;
        // "Loading" and "Segmenting" are different waits with different
        // lengths, and saying which one it is, is most of what makes a long
        // wait tolerable: ~20 s once for the model, then ~0.1-0.3 s a click.
        const samRunning = segStatus.sam === "Running…";
        if (samRunning && !samReady) return { text: `Loading SAM2 model${secondsSince(segStartedAt.sam)}`, busy: true };
        if (segMethod === "compare") {
            const running = (segStatus.higra === "Running…" ? 1 : 0) + (samRunning ? 1 : 0);
            if (running > 0) return { text: `Segmenting · Higra + SAM2${secondsSince(Math.min(segStartedAt.higra ?? Infinity, segStartedAt.sam ?? Infinity))}`, busy: true };
            if (samWarming) return { text: "Loading SAM2 model…", busy: true };
            const parts: string[] = [];
            if (segElapsedMs.higra !== undefined) parts.push(`higra ${(segElapsedMs.higra / 1000).toFixed(1)} s`);
            if (segElapsedMs.sam !== undefined) parts.push(`sam2 ${(segElapsedMs.sam / 1000).toFixed(1)} s`);
            return parts.length ? { text: parts.join(" · "), busy: false } : null;
        }
        const label = segMethod === "sam" ? "SAM2" : "Higra";
        if (segStatus[segMethod] === "Running…") return { text: `Segmenting · ${label}${secondsSince(segStartedAt[segMethod])}`, busy: true };
        if (segMethod === "sam" && samWarming) return { text: "Loading SAM2 model…", busy: true };
        const ms = segElapsedMs[segMethod];
        if (ms !== undefined) return { text: `${label} · ${(ms / 1000).toFixed(1)} s`, busy: false };
        return null;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tool, segMethod, segStatus, segElapsedMs, segStartedAt, statusNow, samReady, samWarming, hierarchyStatus, hierarchyOverlaySrc, numRegions, autoSegMode, namesPieces]);

    // Everything the inspector and the status bar need, in one report. The
    // callback is stable in App (useCallback), so this only fires when one
    // of the values below actually changes.
    useEffect(() => {
        onFrameState({
            naturalWidth: nat?.w ?? 0,
            naturalHeight: nat?.h ?? 0,
            selection: selectionInfo,
            status: statusLine,
        });
    }, [nat, selectionInfo, statusLine, onFrameState]);

    const isCompareMode = tool === "select" && segMethod === "compare";
    const hasVisibleLayer = layers.some(l => l.visible);
    const isSplitView = viewMode === "split" && !isCompareMode && hasVisibleLayer;
    const isGrayscaleView = viewMode === "grayscale" && !isCompareMode && hasVisibleLayer;
    const displayOverlaySrc = tool === "autoSegment" ? hierarchyOverlaySrc : activeOverlaySrc;

    // Compare mode's two panes always fit their own half of the container —
    // deliberately ignoring `zoom`/`panOffset` (those drive pixel-level
    // editing, comparison is a "look at the whole result" view). Pane
    // labels/status float over the image (absolute-positioned) rather than
    // taking their own row, so both panes can share one rect.
    const comparePanes = useMemo(() => {
        if (!containerSize) return null;
        const paneWidth = (containerSize.w - COMPARE_GAP) / 2;
        return {
            left: { x: 0, y: 0, width: paneWidth, height: containerSize.h },
            right: { x: paneWidth + COMPARE_GAP, y: 0, width: paneWidth, height: containerSize.h },
        };
    }, [containerSize]);
    const compareImageRect = useMemo(() => {
        if (!nat || !comparePanes) return ZERO_RECT;
        const { width, height } = comparePanes.left;
        const scale = fitWithPadding(width, height, nat.w, nat.h, COMPARE_PAD);
        return getScaledRect(width, height, nat.w, nat.h, scale);
    }, [nat, comparePanes]);

    return (
        <div className="w-full h-full flex flex-col min-h-0 bg-canvas">
            <ContextOptionsBar
                tool={tool}
                radius={toolRadius}
                onRadiusChange={setToolRadius}
                hasActiveLayer={!!activeLayerId}
                segMethod={segMethod}
                onSegMethodChange={setSegMethod}
                samCandidateScores={segMethod === "sam" ? samCandidates?.scores ?? null : null}
                samCandidateIndex={samCandidateIndex}
                onSamCandidateSelect={setSamCandidateIndex}
                numRegions={numRegions}
                onNumRegionsChange={setNumRegions}
                autoSegMode={autoSegMode}
                onAutoSegModeChange={changeAutoSegMode}
                namesText={namesText}
                onNamesTextChange={setNamesText}
                onProposeNames={proposeByNames}
                namesBusy={!!hierarchyStatus}
                namesMissing={namesMissing}
                lassoWidth={lassoWidth}
                onLassoWidthChange={setLassoWidth}
                lassoContrast={lassoContrast}
                onLassoContrastChange={setLassoContrast}
            />

            <div className="relative flex-1 min-h-0 overflow-hidden">
                {/* Anchored bottom-left, not centred over the image: the
                    painting is the thing being examined, and a banner across
                    the middle of it hid exactly what the user was looking at.
                    The label sits on a solid surface rather than a red tint —
                    danger-on-danger was barely legible. English, to match the
                    rest of the interface. */}
                {segError && (
                    <div className="absolute bottom-4 left-4 z-30 max-w-[min(30rem,80%)] bg-surface-3 border-l-2 border-danger text-fg text-sm px-3 py-2 shadow-lg flex items-start gap-2">
                        <span className="font-semibold text-danger shrink-0">Segmentation failed</span>
                        <span className="break-words text-fg-secondary">{segError}</span>
                        <button
                            onClick={() => setSegError(null)}
                            className="ml-1 text-fg-secondary hover:text-fg shrink-0 leading-none"
                            aria-label="Dismiss"
                        >
                            ×
                        </button>
                    </div>
                )}
                <div
                    ref={containerRef}
                    className="relative w-full h-full"
                    style={{
                        cursor: isPanning
                            ? "grabbing"
                            : tool === "pan" ? "grab"
                            : tool === "zoom" ? "zoom-in"
                            : undefined,
                    }}
                    // Right-click is "zoom out" for the Zoom tool, so the
                    // context menu must not open on top of it.
                    onContextMenu={tool === "zoom" ? (e) => e.preventDefault() : undefined}
                    onPointerDown={handleContainerPointerDown}
                    onPointerMove={handleContainerPointerMove}
                    onPointerUp={handleContainerPointerUp}
                    onPointerLeave={handleContainerPointerUp}
                >
                    {/* Always mounted: onLoad is what populates `nat` in the first
                        place, so gating this on `ready` would deadlock. Renders
                        as a 0×0 (invisible) rect until nat+containerSize are known.
                        Hidden (not unmounted) in Compare mode so it keeps tracking
                        `nat`/image-load state without visually competing with the
                        two comparison panes below. */}
                    <div style={{ visibility: isCompareMode || isSplitView ? "hidden" : "visible" }}>
                        {/* The mat (mockup 2C: a cream frame + shadow around the
                            painting, like a real print on a wall) — pure
                            box-shadow so it costs zero layout: it never
                            touches `rect`, the single source of truth every
                            overlay below aligns to pixel-for-pixel. */}
                        {rect.width > 0 && (
                            <div
                                className="absolute pointer-events-none"
                                style={{
                                    left: rect.x,
                                    top: rect.y,
                                    width: rect.width,
                                    height: rect.height,
                                    // "Papel" — the one place the cream is
                                    // still allowed to be a large surface,
                                    // because here it IS the mat around a
                                    // print rather than the colour of the
                                    // software (see index.css).
                                    boxShadow: "0 0 0 16px #EDE6D6, 0 0 0 17px rgba(0,0,0,.45), 0 22px 60px rgba(0,0,0,.5)",
                                }}
                            />
                        )}

                        {/* Base image only here — no overlaySrc. The composite
                            canvas right below is a full, OPAQUE, image-sized
                            bitmap once any layer is visible, so an overlay
                            drawn as part of RecolorCanvas (i.e. UNDER the
                            composite in DOM order) would be invisible the
                            moment a first layer exists. The live segmentation
                            preview is its own <img> below instead, rendered
                            AFTER the composite so it (and the brush marks
                            on top of it) stay visible for every later
                            selection too — not just before any layer exists. */}
                        <RecolorCanvas
                            ref={imgRef}
                            imageSrc={imageData.src}
                            rect={rect}
                            onLoad={handleImgLoad}
                        />

                        {/* Composited recolor result — empty/transparent (base <img>
                            shows through) when there are no visible layers.
                            Opacity 0 (not unmounted) for the "Original" view
                            mode: the canvas keeps its pixels ready so
                            switching back to Result is instant, exactly the
                            "just changes what you're looking at" property a
                            Blender-style toggle needs. */}
                        <canvas
                            ref={compositeCanvasRef}
                            className="absolute pointer-events-none transition-opacity duration-150 ease-taller"
                            style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, opacity: isGrayscaleView ? 0 : 1 }}
                        />

                        {displayOverlaySrc && (
                            <img
                                src={displayOverlaySrc}
                                alt="Segmentation Overlay"
                                draggable={false}
                                onDragStart={(e) => e.preventDefault()}
                                className="absolute pointer-events-none"
                                style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, maxWidth: "none", maxHeight: "none", userSelect: "none" }}
                            />
                        )}

                        {/* Auto Segment: the picked region, drawn over the
                            boundary overlay, plus the surface that catches the
                            click that picks it. */}
                        {ready && tool === "autoSegment" && nat && (
                            <>
                                <canvas
                                    ref={hoverCanvasRef}
                                    className="absolute pointer-events-none"
                                    style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
                                />
                                <canvas
                                    ref={pickCanvasRef}
                                    data-role="auto-segment-pick"
                                    className="absolute pointer-events-none"
                                    style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
                                />
                                <PointerPaintLayer
                                    naturalWidth={nat.w}
                                    naturalHeight={nat.h}
                                    rect={rect}
                                    cursor={regionIndexRef.current ? "crosshair" : "progress"}
                                    onPaint={handleHierarchyPick}
                                    onHover={handleHierarchyHover}
                                    onHoverEnd={clearHierarchyHover}
                                />
                            </>
                        )}

                        {/* The selected areas' numbers -- what the assistant
                            calls them ("a 1", "a 2"). Every tool's selection
                            gets one, not only Auto Segment's pieces. */}
                        {ready && nat && areaBadges.map((b) => (
                            <div
                                key={b.n}
                                data-role="area-badge"
                                className="absolute pointer-events-none z-10 min-w-5 h-5 px-1 flex items-center justify-center rounded-full bg-ink/85 text-fg font-mono text-[11px] font-semibold border border-border-strong"
                                style={{
                                    left: rect.x + ((b.anchor.x + 0.5) * rect.width) / nat.w,
                                    top: rect.y + ((b.anchor.y + 0.5) * rect.height) / nat.h,
                                    transform: "translate(-50%, -50%)",
                                }}
                            >
                                {b.n}
                            </div>
                        ))}

                        {/* Above the tint, below the markers: the edge of
                            what is selected, readable over any grey. */}
                        {ready && nat && selectionAlpha && (
                            <SelectionOutline
                                alpha={selectionAlpha}
                                naturalWidth={nat.w}
                                naturalHeight={nat.h}
                                rect={rect}
                            />
                        )}

                        {ready && tool === "select" && nat && (
                            <BrushOverlay
                                naturalWidth={nat.w}
                                naturalHeight={nat.h}
                                rect={rect}
                                mask={mask}
                                onPaint={paintCounted}
                                radius={toolRadius}
                                busy={segStatus[segMethod === "sam" ? "sam" : "higra"] === "Running…"}
                                lines={brushLines}
                            />
                        )}

                        {ready && tool === "lasso" && nat && (
                            <MagneticLassoOverlay
                                key={lassoResetToken}
                                naturalWidth={nat.w}
                                naturalHeight={nat.h}
                                rect={rect}
                                gradientField={gradientField}
                                width={lassoWidth}
                                contrast={lassoContrast / 100}
                                onClose={setLassoMask}
                            />
                        )}
                    </div>

                    {ready && (tool === "brush" || tool === "eraser") && nat && activeLayerId && (
                        <PointerPaintLayer
                            naturalWidth={nat.w}
                            naturalHeight={nat.h}
                            rect={rect}
                            cursor={tool === "eraser" ? "cell" : "crosshair"}
                            onPaint={(x, y, prev) => onPaintLayer(x, y, toolRadius, nat.w, nat.h, tool === "eraser", prev)}
                        />
                    )}

                    {/* Compare mode (Fase C): Higra pane stays interactive (same
                        BrushOverlay/mask as the single view, just repositioned to
                        the left half) so painting new markers still works and
                        drives both backends; SAM's pane is read-only. */}
                    {isCompareMode && comparePanes && nat && (
                        <>
                            <div
                                className="absolute"
                                style={{ left: comparePanes.left.x, top: comparePanes.left.y, width: comparePanes.left.width, height: comparePanes.left.height }}
                            >
                                <div className="relative w-full h-full bg-bg border border-border overflow-hidden">
                                    <RecolorCanvas imageSrc={imageData.src} overlaySrc={higraOverlaySrc} rect={compareImageRect} />
                                    <BrushOverlay
                                        naturalWidth={nat.w}
                                        naturalHeight={nat.h}
                                        rect={compareImageRect}
                                        mask={mask}
                                        onPaint={paintCounted}
                                        radius={toolRadius}
                                        busy={anyRunning}
                                    />
                                    <PaneLabel accentClass="bg-sun">Higra</PaneLabel>
                                    {(segStatus.higra || segElapsedMs.higra !== undefined) && (
                                        <span className="absolute bottom-2 left-2 font-mono text-[11px] text-fg-secondary bg-bg/85 border border-border px-1.5 py-0.5 pointer-events-none">
                                            {segStatus.higra ?? `higra · ${segElapsedMs.higra} ms`}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div
                                className="absolute"
                                style={{ left: comparePanes.right.x, top: comparePanes.right.y, width: comparePanes.right.width, height: comparePanes.right.height }}
                            >
                                <div className="relative w-full h-full bg-bg border border-border overflow-hidden">
                                    <RecolorCanvas imageSrc={imageData.src} overlaySrc={samOverlaySrc} rect={compareImageRect} />
                                    <PaneLabel accentClass="bg-sam2">SAM2</PaneLabel>
                                    {(segStatus.sam || segElapsedMs.sam !== undefined) && (
                                        <span className="absolute bottom-2 left-2 font-mono text-[11px] text-fg-secondary bg-bg/85 border border-border px-1.5 py-0.5 pointer-events-none">
                                            {segStatus.sam ?? `sam2 · ${segElapsedMs.sam} ms`}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </>
                    )}

                    {/* Split view (mockup 2D's "VIEW" control, adapted): the
                        grayscale original and the recolored result side by
                        side, reusing the same pane layout Compare mode uses
                        above — neither pane is interactive here, this is a
                        "look at the whole result" view, not an editing one. */}
                    {isSplitView && comparePanes && nat && (
                        <>
                            <div
                                className="absolute"
                                style={{ left: comparePanes.left.x, top: comparePanes.left.y, width: comparePanes.left.width, height: comparePanes.left.height }}
                            >
                                <div className="relative w-full h-full bg-bg border border-border overflow-hidden">
                                    <RecolorCanvas imageSrc={imageData.src} rect={compareImageRect} />
                                    <PaneLabel>Grayscale</PaneLabel>
                                </div>
                            </div>
                            <div
                                className="absolute"
                                style={{ left: comparePanes.right.x, top: comparePanes.right.y, width: comparePanes.right.width, height: comparePanes.right.height }}
                            >
                                <div className="relative w-full h-full bg-bg border border-border overflow-hidden">
                                    <RecolorCanvas imageSrc={splitCompositeUrl ?? imageData.src} rect={compareImageRect} />
                                    <PaneLabel accentClass="bg-sun">Result</PaneLabel>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* View mode toggle — Original/Result/Split — only meaningful
                    once there's something to compare, and Compare mode
                    already owns this corner of the screen for Higra-vs-SAM.
                    Tab cycles through the same three states (see
                    cycleViewMode in the imperative handle) — the button
                    group exists so the states are discoverable and
                    clickable, not just a hidden shortcut. */}
                {!isCompareMode && hasVisibleLayer && (
                    <div className="absolute right-4 bottom-4 z-20 flex border border-border-strong shadow-lg backdrop-blur-sm" role="group" aria-label="Canvas view">
                        {VIEW_MODES.map((mode, i) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => setViewMode(mode)}
                                aria-pressed={viewMode === mode}
                                title={
                                    mode === "grayscale" ? "Show the original, layers hidden (Tab to cycle)"
                                        : mode === "result" ? "Show the composited result (Tab to cycle)"
                                        : "Show original and result side by side (Tab to cycle)"
                                }
                                className={`font-label h-7 px-3 text-[10.5px] font-semibold uppercase tracking-wide transition-colors duration-150 ease-taller
                                    ${i > 0 ? "border-l border-border-strong" : ""}
                                    ${viewMode === mode ? "bg-surface-3 text-fg" : "bg-bg/85 text-fg-secondary hover:text-fg"}`}
                            >
                                {VIEW_MODE_LABEL[mode]}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <StatusBar
                naturalWidth={nat?.w ?? 0}
                naturalHeight={nat?.h ?? 0}
                status={statusLine}
                zoomPct={zoomPct}
                onZoomIn={() => zoomTo(scale * ZOOM_STEP)}
                onZoomOut={() => zoomTo(scale / ZOOM_STEP)}
                onZoomFit={zoomFit}
                onZoom100={() => { setZoom(1); setPanOffset({ x: 0, y: 0 }); }}
            />
        </div>
    );
});

RecolorFrame.displayName = "RecolorFrame";

export default RecolorFrame;
