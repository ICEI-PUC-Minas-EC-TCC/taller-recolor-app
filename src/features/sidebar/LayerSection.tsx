// src/features/sidebar/LayerSection.tsx
// The active layer's own controls — pigment/ramp, method, intensity. Was
// "PaletteSection", one of the four inspector tabs, which meant the colour
// of the thing you had just selected was one click away from being visible
// and its panel spent most of its life saying "No active layer." It was then
// its own standalone section, floating above the Layers list it belonged
// to — which read as two separate ideas ("the thing I'm editing" and "the
// stack it lives in") for what is really one idea. It's now rendered INSIDE
// the active row of LayersSection.tsx instead, directly under the layer it
// controls — an accordion, not two adjacent panels. The name/provenance
// header that used to live here moved into the row itself for the same
// reason (the row already says the name — repeating it just above its own
// controls was the two-panel problem in miniature).
//
// Same rule as the Selection block: sub-headings and alignment carry the
// structure, no boxes.

import React, { useState } from "react";
import { MdAdd } from "react-icons/md";
import type { Layer } from "@/types/app";
import { DEFAULT_SWATCHES, DEFAULT_RAMP_LOWLIGHT, DEFAULT_RAMP_HIGHLIGHT } from "./palette";
import ColorPickerModal from "@/features/colorpicker/ColorPickerModal";
import { tallerHues } from "@/features/ai/tallerPalette";

interface LayerSectionProps {
    activeLayer: Layer;
    onSelectColor: (hex: string) => void;
    onIntensityChange: (intensity: number) => void;
    onMethodChange: (method: Layer["method"]) => void;
    onRampLowlightChange: (hex: string) => void;
    onRampHighlightChange: (hex: string) => void;
    // Drops the layer's gradient (AI assistant), back to its single ramp.
    onRemoveGradient?: () => void;
}

// Value Ramp first: it's the default for a new layer (App.tsx
// addLayerFromSelection) and the primary way this app tests color against
// the reference paintings, so it reads as the main option, not an add-on
// next to Hue Shift.
const METHODS: { id: NonNullable<Layer["method"]>; label: string }[] = [
    { id: "valueRamp", label: "Value Ramp" },
    { id: "hueShift", label: "Hue Shift" },
];

// Which swatch (if any) the color picker modal is currently editing —
// "main" writes through onSelectColor (same field the hueShift Pigment grid
// uses), the other two through their own ramp-anchor handlers.
type EditingSlot = "main" | "lowlight" | "highlight" | null;

const LayerSection: React.FC<LayerSectionProps> = ({
    activeLayer,
    onSelectColor,
    onIntensityChange,
    onMethodChange,
    onRampLowlightChange,
    onRampHighlightChange,
    onRemoveGradient,
}) => {
    // Custom colors live for the session, alongside the defaults. Persisting
    // them belongs with the rest of the palette work (the .jotg format already
    // carries a `palette` field) — this at least makes the "+" button real.
    const [customSwatches, setCustomSwatches] = useState<string[]>([]);
    const [editingSlot, setEditingSlot] = useState<EditingSlot>(null);

    function handleAddColor(hex: string) {
        setCustomSwatches((prev) => (prev.includes(hex) ? prev : [...prev, hex]));
        onSelectColor(hex);
    }

    const method = activeLayer.method ?? "hueShift";
    const lowlight = activeLayer.rampLowlight ?? DEFAULT_RAMP_LOWLIGHT;
    const highlight = activeLayer.rampHighlight ?? DEFAULT_RAMP_HIGHLIGHT;

    // The modal is shared by all three slots — what it commits to depends on
    // which one opened it, so this needs to be resolved before rendering,
    // not baked into a single onAddColor prop.
    function commitEditingSlot(hex: string) {
        if (editingSlot === "lowlight") onRampLowlightChange(hex);
        else if (editingSlot === "highlight") onRampHighlightChange(hex);
        else handleAddColor(hex); // "main" — same field the Pigment grid edits
    }

    return (
        <div className="flex flex-col gap-4">
            {/* Two color models for the same region — see utils/recolor.ts.
                Marked by an underline (not a solid fill), same convention as
                the Higra/SAM2 switch in ContextOptionsBar: picking a color
                model is a setting, not the primary action of the screen. */}
            <div className="flex items-center gap-3">
                <span className="section-label">Method</span>
                <div className="flex items-stretch self-stretch" role="group" aria-label="Recolor method">
                    {METHODS.map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            onClick={() => onMethodChange(m.id)}
                            title={m.id === "hueShift" ? "Shift the region's own hue toward one pigment" : "Map lightness onto a lowlight/main/highlight ramp"}
                            className={`h-7 px-2 font-label text-[11px] font-semibold uppercase tracking-wide border-b-2 transition-colors duration-150 ease-taller
                                ${method === m.id
                                    ? "text-fg border-b-sun"
                                    : "text-fg-secondary border-b-transparent hover:text-fg"}`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Swatches are circles — "square = system, circle = matter"
                (mockup 2A grammar: pigments are matter, not UI chrome) — the
                active one grows and gets a double ring. */}
            {method === "hueShift" ? (
                <div>
                    <div className="section-label mb-2">Pigment</div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        {[...DEFAULT_SWATCHES, ...customSwatches].map((color) => {
                            const active = activeLayer.color === color;
                            return (
                                <button
                                    key={color}
                                    type="button"
                                    title={color}
                                    onClick={() => onSelectColor(color)}
                                    className={`rounded-full transition-all duration-150 ease-taller ${active ? "w-8 h-8" : "w-6 h-6"}`}
                                    style={{
                                        backgroundColor: color,
                                        boxShadow: active
                                            ? "0 0 0 3px var(--color-surface-2), 0 0 0 5px var(--color-fg)"
                                            : "0 0 0 1px var(--color-border-strong)",
                                    }}
                                />
                            );
                        })}
                        <button
                            type="button"
                            title="Add colour"
                            onClick={() => setEditingSlot("main")}
                            className="w-6 h-6 rounded-full border border-dashed border-border-strong text-fg-secondary hover:text-fg hover:border-fg-secondary flex items-center justify-center transition-colors duration-100 ease-taller"
                        >
                            <MdAdd className="text-xs" />
                        </button>
                    </div>
                </div>
            ) : (
                <div>
                    <div className="section-label mb-2">Value ramp</div>
                    <div className="flex flex-col gap-2.5">
                        {(
                            [
                                { slot: "lowlight" as const, label: "Lowlight", color: lowlight },
                                { slot: "main" as const, label: "Main", color: activeLayer.color },
                                { slot: "highlight" as const, label: "Highlight", color: highlight },
                            ]
                        ).map(({ slot, label, color }) => (
                            <button
                                key={slot}
                                type="button"
                                onClick={() => setEditingSlot(slot)}
                                title={`${label}: ${color}`}
                                className="flex items-center gap-3 text-left hover:opacity-80 transition-opacity duration-100 ease-taller"
                            >
                                <span
                                    className="w-6 h-6 rounded-full shrink-0"
                                    style={{ backgroundColor: color, boxShadow: "0 0 0 1px var(--color-border-strong)" }}
                                />
                                <span className="text-[12px] text-fg-secondary">{label}</span>
                                <span className="font-mono text-[11px] text-fg-secondary ml-auto">{color}</span>
                            </button>
                        ))}
                    </div>
                    {/* The Taller's starting hues (three tubes and their even
                        pairs, tallerPalette.ts). Clicking one sets Main; the
                        ramp then mixes it "with grey at the object's value"
                        pixel by pixel -- Morassi's account of the method. */}
                    <div className="mt-3 flex items-center gap-2.5" data-role="taller-hues">
                        <span className="text-[12px] text-fg-secondary" title="Hues from the Taller's five tubes: white, black, red sienna, ultramarine, yellow ochre (Morassi 2004)">Taller</span>
                        {tallerHues().map(({ hex, recipe }) => (
                            <button
                                key={hex}
                                type="button"
                                title={`${recipe} — ${hex}`}
                                aria-label={`Taller hue: ${recipe}`}
                                onClick={() => onSelectColor(hex)}
                                className="w-5 h-5 rounded-full shrink-0 transition-transform duration-100 ease-taller hover:scale-110"
                                style={{
                                    backgroundColor: hex,
                                    boxShadow: activeLayer.color.toUpperCase() === hex
                                        ? "0 0 0 2px var(--color-surface-2), 0 0 0 3px var(--color-fg)"
                                        : "0 0 0 1px var(--color-border-strong)",
                                }}
                            />
                        ))}
                    </div>
                    {/* A gradient (made by the AI assistant) must be visible
                        where the layer's colours are -- otherwise the ramp
                        above reads as the whole story and the far end of the
                        layer has no explanation. */}
                    {activeLayer.gradientTo && (
                        <div className="mt-3 flex items-center gap-3" data-role="layer-gradient">
                            <span className="text-[12px] text-fg-secondary">
                                Gradient {{ down: "↓", up: "↑", right: "→", left: "←", "down-right": "↘", "down-left": "↙", "up-right": "↗", "up-left": "↖" }[activeLayer.gradientDirection ?? "down"]}
                            </span>
                            {[activeLayer.gradientTo.lowlight, activeLayer.gradientTo.main, activeLayer.gradientTo.highlight].map((c, i) => (
                                <span key={i} title={c} className="w-4 h-4 rounded-full shrink-0"
                                    style={{ backgroundColor: c, boxShadow: "0 0 0 1px var(--color-border-strong)" }} />
                            ))}
                            {onRemoveGradient && (
                                <button type="button" onClick={onRemoveGradient}
                                    className="ml-auto text-[11px] text-fg-secondary hover:text-fg underline-offset-2 hover:underline">
                                    Remove
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            <label className="block">
                <div className="flex items-baseline justify-between mb-2">
                    <span className="section-label">Intensity</span>
                    <span className="font-mono text-[11px] text-fg">{activeLayer.intensity}%</span>
                </div>
                <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeLayer.intensity}
                    onChange={(e) => onIntensityChange(Number(e.target.value))}
                    className="w-full"
                />
            </label>

            <ColorPickerModal
                open={editingSlot !== null}
                onClose={() => setEditingSlot(null)}
                onAddColor={commitEditingSlot}
                initial={editingSlot === "lowlight" ? lowlight : editingSlot === "highlight" ? highlight : activeLayer.color}
            />
        </div>
    );
};

export default LayerSection;
