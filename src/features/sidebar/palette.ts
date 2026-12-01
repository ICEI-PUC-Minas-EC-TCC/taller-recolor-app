// src/features/sidebar/palette.ts
// Shared default swatches — used by PaletteSection.tsx (to render them) and
// App.tsx (as the default color for a newly-created layer), so the two
// never drift apart.
export const DEFAULT_SWATCHES = ["#D9A227", "#C2452D", "#215C7E", "#2E7256", "#EDE6D6"];

// Default lowlight/highlight anchors for a new "valueRamp" layer (see
// LayerSection.tsx and utils/recolor.ts) — mixed toward black/white rather
// than any of the pigments above, since they stand in for shadow and light,
// not for a chosen hue. Shared between App.tsx (layer creation) and
// RecolorFrame.tsx (the fallback used if a layer somehow reaches the
// composite step with either anchor still unset) so the two never drift.
export const DEFAULT_RAMP_LOWLIGHT = "#2A1E14";
export const DEFAULT_RAMP_HIGHLIGHT = "#F2E9D8";
