// src/types/app.ts
// Core app-level domain types, shared across features. Used to live inline
// in App.tsx (exported from a component file) — moved here so any feature
// can depend on them without importing the root App component.

import type { RecolorMethod, RampColors, GradientDirection } from "@/features/frame/utils/recolor";
export type { RecolorMethod, RampColors, GradientDirection };

// "select" = interactive marker-based region selection for segmentation
// (drag = FG, right-drag = BG — see BrushOverlay.tsx). "brush"/"eraser" paint
// directly onto the active Layer's mask alpha (see PointerPaintLayer.tsx) —
// this used to be fused into "select" (Sessão 6, docs/findings.md) back when
// there was no real layer/recolor engine to paint onto; now that one exists
// (Sessão 7), the distinct tools from docs/roadmap.md Fase A make sense
// again. "autoSegment" (was "magic") is visible but disabled until Higra/SAM
// land — see docs/roadmap.md Fase C. "lasso" traces a cheapest-path line
// that clings to real edges (utils/magneticLasso.ts) — a second, purely
// client-side way to select a region, for exactly the case Higra/SAM2 both
// struggle with: two objects painted at nearly the same grayscale value,
// separated only by a drawn outline (see MagneticLassoOverlay.tsx header).
export type ToolType = "select" | "brush" | "eraser" | "autoSegment" | "lasso" | "zoom" | "pan";

// Which backend answers a "select" marker query (docs/roadmap.md Fase C,
// diferenciador-âncora 1). "compare" runs both and shows them side by side
// (RecolorFrame.tsx) instead of compositing one result onto the canvas.
export type SegMethod = "higra" | "sam" | "compare";

// One recolored region, created from a committed selection ("Add Layer" in
// ContextOptionsBar). See src/features/frame/utils/recolor.ts for the color
// math and docs/findings.md for why it works this way (cluster-preserving
// hue shift, not a flat color fill).
export interface Layer {
    id: string;
    name: string;
    maskAlpha: Uint8ClampedArray; // length = image width*height (natural pixels)
    color: string; // target hex color — the ONLY color for "hueShift", the ramp's "main" anchor for "valueRamp"
    intensity: number; // 0–100
    visible: boolean;
    // Which recolor engine this layer uses (utils/recolor.ts). Optional and
    // defaults to "hueShift" so layers loaded from an older .jotg (or built
    // before this field existed) keep behaving exactly as before.
    method?: RecolorMethod;
    // The other two ramp anchors, only meaningful when method === "valueRamp"
    // (see LayerSection.tsx). Kept as two separate optional fields rather
    // than folding them into one `ramp` object so a plain object patch
    // (`updateActiveLayer({ rampLowlight: hex })`) doesn't need to know the
    // other anchor's current value.
    rampLowlight?: string;
    rampHighlight?: string;
    // Optional "valueRamp" gradient (utils/recolor.ts RampGradient): the
    // ramp at the far end, and where the far end is. Absent = one ramp.
    // Set by the AI colour plan ("the coat goes from orange to green").
    gradientTo?: RampColors;
    gradientDirection?: GradientDirection;
    // How this region was arrived at, recorded when it was committed. Shown
    // under the layer's name in the inspector — provenance is the difference
    // between a list of coloured shapes and an instrument that can tell you
    // what produced each one.
    source?: LayerSource;
}

export interface LayerSource {
    // "Higra" | "SAM2" — which backend answered.
    method: string;
    // "markers" = the user marked it and the backend grew a region from
    // that; "region" = they picked a region straight out of a hierarchy cut.
    origin: "markers" | "region";
    // Marker strokes spent on it (a drag counts once). Always 1 for a picked
    // region.
    marks: number;
}

export interface TabInfo {
    id: string;
    name: string;
    active: boolean;
    imageData?: { src: string; name: string };
    layers: Layer[];
    activeLayerId: string | null;
    // A user-loaded color photo of the same painting, used only to compute a
    // real ΔE2000 reading (RightSidebar ReferenceSection) — never fabricated,
    // see docs on "explicit scope cuts" in the redesign plan.
    referenceImage?: { src: string; name: string };
}

// What the canvas frame reports up about the document it is showing, so the
// inspector can be contextual without the frame's internals being lifted
// into App (see RightSidebar.tsx — the panel now shows a SELECTION block
// only while a selection exists, which means something has to tell it).
export interface SelectionInfo {
    // Which tool produced it — Select's marker-driven result, a region
    // picked out of the Auto Segment hierarchy, or a closed Magnetic Lasso
    // loop.
    source: "select" | "autoSegment" | "lasso";
    // Measured from the actual mask, never estimated.
    pixels: number;
    // Share of the image, 0..1.
    fraction: number;
    // Marker strokes behind this selection, counted as they are drawn (a
    // drag is one stroke, not one per pointer event). Null for Auto Segment
    // and Lasso, neither of which has markers — a region pick or a closed
    // loop is the whole gesture.
    markers: { fg: number; bg: number } | null;
    // The backend that answered, for the layer's provenance line.
    method: string;
    // How many numbered areas the selection is made of (Auto Segment pieces
    // added with Ctrl/Shift-click); 1 for any other selection. The AI
    // assistant addresses them by number.
    areaCount?: number;
}

export interface FrameState {
    naturalWidth: number;
    naturalHeight: number;
    selection: SelectionInfo | null;
    // One line for the status bar's middle slot: what the backend is doing
    // right now, or what it last did. Null while nothing has happened.
    status: { text: string; busy: boolean } | null;
}
