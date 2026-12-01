// src/features/sidebar/ReferenceSection.tsx
// The mockup's "REFERENCE" card — but showing a real, client-computed
// ΔE2000 reading (utils/deltaE.ts) between the current recolored result and
// a user-loaded color photo of the same painting, never a fabricated
// number.
//
// This block renders its body only; the "REFERENCE" heading belongs to the
// inspector's shared Section (see Section.tsx). Its unloaded state is one
// line and one button rather than a paragraph — it sits at the bottom of a
// column of things that are actually happening, and shouldn't shout.

import React from "react";
import { MdImageSearch, MdClose } from "react-icons/md";

export type ReferenceResult =
    | { deltaE: number }
    | { mismatch: true; compositeSize: { width: number; height: number }; referenceSize: { width: number; height: number } }
    | null;

interface ReferenceSectionProps {
    referenceName?: string;
    result: ReferenceResult;
    onLoadReference: () => void;
    onClearReference: () => void;
}

// Rough, commonly-cited perceptibility bands for CIEDE2000 — not a claim of
// scientific precision, just enough to color the number usefully.
function deltaEColorClass(deltaE: number): string {
    if (deltaE < 2) return "text-success";
    if (deltaE < 5) return "text-fg";
    return "text-danger";
}

const ReferenceSection: React.FC<ReferenceSectionProps> = ({ referenceName, result, onLoadReference, onClearReference }) => {
    if (!referenceName) {
        return (
            <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-fg-secondary">No reference loaded</span>
                <button
                    type="button"
                    onClick={onLoadReference}
                    title="Load a colour photo of this painting to score the recolor against it (ΔE2000)"
                    className="h-7 px-2.5 shrink-0 flex items-center gap-1.5 text-xs font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 transition-colors duration-100 ease-taller"
                >
                    <MdImageSearch className="text-sm" />
                    Load
                </button>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-fg truncate" title={referenceName}>{referenceName}</span>
                <button
                    type="button"
                    title="Remove reference"
                    onClick={onClearReference}
                    className="w-6 h-6 flex items-center justify-center text-fg-secondary hover:text-fg shrink-0"
                >
                    <MdClose className="text-sm" />
                </button>
            </div>

            {result === null && <p className="text-xs text-fg-secondary">Comparing…</p>}

            {result && "mismatch" in result && (
                <p className="text-xs text-danger">
                    Reference is {result.referenceSize.width}×{result.referenceSize.height}, image is{" "}
                    {result.compositeSize.width}×{result.compositeSize.height} — pick a pixel-aligned photo of the
                    same painting.
                </p>
            )}

            {result && "deltaE" in result && (
                <div>
                    <div className="flex items-baseline gap-1.5">
                        <span className={`font-mono text-2xl font-medium ${deltaEColorClass(result.deltaE)}`}>
                            {result.deltaE.toFixed(1)}
                        </span>
                        <span className="text-[11px] font-mono text-fg-secondary">ΔE2000</span>
                    </div>
                    <p className="text-[11px] text-fg-secondary mt-1">under 2 = imperceptible · under 5 = close</p>
                </div>
            )}
        </div>
    );
};

export default ReferenceSection;
