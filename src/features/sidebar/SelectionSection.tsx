// src/features/sidebar/SelectionSection.tsx
// The block that only exists while there IS a selection — and the reason
// the inspector stopped being tabbed. "Create layer" used to live in the
// context bar at the top of the canvas, far away from the layer list it
// feeds; the selection's own numbers lived nowhere at all.
//
// Laid out as readings, not as cards: a row of labels over a row of values,
// then a plain line of prose for the markers. Four little bordered tiles
// would say "dashboard"; this is supposed to say "instrument". Alignment
// and the labels do the grouping — no boxes.
//
// Every number is measured from the real thing (RecolorFrame counts the
// committed alpha; the marker counts are the user's own strokes as they are
// drawn). Notably absent: an IoU against the reference. There is no
// per-selection ground-truth mask to compute one from — the reference is a
// colour photograph, which supports the ΔE reading below and nothing more —
// and this app does not print numbers it cannot stand behind.

import React from "react";
import { MdLayers, MdRestartAlt } from "react-icons/md";
import type { SelectionInfo } from "@/types/app";

interface SelectionSectionProps {
    selection: SelectionInfo;
    onCreateLayer: () => void;
    onClear: () => void;
}

function formatPixels(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
    return String(n);
}

const Reading: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div className="min-w-0">
        <div className="section-label mb-1">{label}</div>
        <div className="font-mono text-lg text-fg leading-none truncate">{value}</div>
    </div>
);

const SelectionSection: React.FC<SelectionSectionProps> = ({ selection, onCreateLayer, onClear }) => (
    <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-x-4">
            <Reading label="Area" value={`${(selection.fraction * 100).toFixed(1)}%`} />
            <Reading label="Pixels" value={formatPixels(selection.pixels)} />
        </div>

        {selection.markers && (
            <div>
                <div className="section-label mb-1">Markers</div>
                <div className="text-[13px] text-fg-secondary">
                    <span className="text-fg-mark">{selection.markers.fg} foreground</span>
                    <span className="mx-1.5">·</span>
                    <span className="text-bg-mark">{selection.markers.bg} background</span>
                </div>
            </div>
        )}

        <div className="flex gap-2">
            <button
                type="button"
                onClick={onCreateLayer}
                className="flex-1 h-9 flex items-center justify-center gap-2 text-[13px] font-semibold text-ink bg-sun hover:bg-sun-hover active:bg-sun-pressed transition-colors duration-100 ease-taller"
            >
                <MdLayers className="text-base" />
                Create layer
                {/* The keyboard route is advertised on the control itself —
                    committing is the one thing done over and over, and the
                    hand should be able to stay on the painting. */}
                <span className="ml-auto font-mono text-xs text-ink/60">↵</span>
            </button>
            <button
                type="button"
                onClick={onClear}
                title="Discard this selection (Esc)"
                className="w-9 h-9 flex items-center justify-center text-fg-secondary border border-border hover:border-border-strong hover:bg-surface-4 hover:text-fg transition-colors duration-100 ease-taller"
            >
                <MdRestartAlt className="text-base" />
            </button>
        </div>
    </div>
);

export default SelectionSection;
