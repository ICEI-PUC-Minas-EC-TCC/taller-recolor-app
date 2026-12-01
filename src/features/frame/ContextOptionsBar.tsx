// src/features/frame/ContextOptionsBar.tsx
// 48px bar under the document tabs, showing parameters for the active tool
// (design doc §8.5).
//
// Two things changed with the graphite refresh:
//
// 1. It no longer carries "Add Layer"/"Clear". Committing a selection is
//    not a tool parameter — it is what you do with the selection, and it
//    now lives in the inspector's SELECTION block, next to the layer list
//    it feeds (see RightSidebar.tsx).
// 2. Method and mode are no longer the same control. Higra and SAM2 are
//    two methods (pick one); Compare is a MODE (run both, show them side
//    by side). Fusing them into one three-up segmented control was an
//    information-architecture bug, not just a visual one: it implied
//    Compare was a third algorithm. They are now a two-up method switch —
//    marked by an underline rather than a solid ochre fill, because
//    choosing a backend is a setting, not the primary action of the screen
//    — plus a separate Compare toggle.

import React, { useLayoutEffect, useRef, useState } from "react";
import type { ToolType, SegMethod } from "@/types/app";

export type AutoSegMode = "granularity" | "names";

interface ContextOptionsBarProps {
    tool: ToolType;
    radius: number;
    onRadiusChange: (radius: number) => void;
    hasActiveLayer: boolean;
    segMethod: SegMethod;
    onSegMethodChange: (method: SegMethod) => void;
    // SAM's ranked candidate scores for the current selection (null outside
    // single-method SAM, or before a result has arrived) — see
    // RecolorFrame.tsx's runSamMultiSegmentation. Picking one re-tints the
    // canvas locally, no backend call.
    samCandidateScores: number[] | null;
    samCandidateIndex: number;
    onSamCandidateSelect: (index: number) => void;
    numRegions: number;
    onNumRegionsChange: (n: number) => void;
    // Auto Segment's two sources of pieces: a cut of the Higra hierarchy at a
    // granularity, or the things a person names (src/backend/names_worker.py).
    // Same pieces afterwards — hover, click, Shift-click, Create layer.
    autoSegMode: AutoSegMode;
    onAutoSegModeChange: (mode: AutoSegMode) => void;
    namesText: string;
    onNamesTextChange: (text: string) => void;
    onProposeNames: () => void;
    namesBusy: boolean;
    // Names the detector found nothing for, from the last proposal.
    namesMissing: string[];
    lassoWidth: number;
    onLassoWidthChange: (n: number) => void;
    lassoContrast: number; // 0-100, UI scale — see remapCostField for the 0-1 math
    onLassoContrastChange: (n: number) => void;
}

const TOOL_LABEL: Record<ToolType, string> = {
    select: "Select",
    brush: "Brush",
    eraser: "Eraser",
    autoSegment: "Auto Segment",
    lasso: "Magnetic Lasso",
    zoom: "Zoom",
    pan: "Pan",
};

const AUTO_SEG_MODES: { id: AutoSegMode; label: string; title: string }[] = [
    { id: "granularity", label: "Granularity", title: "Cut the Higra hierarchy into a number of regions" },
    { id: "names", label: "By names", title: "Find the things you name — horse, wheel, shop sign — and offer them as pieces" },
];

// Which names found nothing, shortened step by step but never down to a
// sentence that hides WHICH ones: the first test with a real list
// (Pizzicagnolo, 14 names, 5 missing) fell through to "Some names were not
// found", the one phrasing a person cannot act on.
function missingHint(missing: string[]): string[] {
    const all = missing.join(", ");
    const variants = [`Not found: ${all} · try another word`, `Not found: ${all}`];
    for (let k = missing.length - 1; k >= 1; k--) {
        variants.push(`Not found: ${missing.slice(0, k).join(", ")} +${missing.length - k}`);
    }
    variants.push(`${missing.length} not found`);
    return variants;
}

const METHODS: { id: "higra" | "sam"; label: string }[] = [
    { id: "higra", label: "Higra" },
    { id: "sam", label: "SAM2" },
];

const Divider = () => <div className="w-px h-5 bg-border-subtle shrink-0" />;

// The hint takes whatever width the controls leave. It used to be clipped
// mid-word ("Drag to add · Righ…") as soon as SAM2's candidate buttons
// appeared at 1280 px. Now it is a list of phrasings, longest first, and it
// shows the longest one that fits whole — or nothing, never a fragment. The
// first phrasing is always the tooltip.
const Hint: React.FC<{ variants: string[]; tone?: "normal" | "warning" }> = ({ variants, tone = "normal" }) => {
    const slotRef = useRef<HTMLSpanElement | null>(null);
    const measureRef = useRef<HTMLSpanElement | null>(null);
    const [pick, setPick] = useState(0);
    const key = variants.join("|");

    useLayoutEffect(() => {
        const slot = slotRef.current;
        const measure = measureRef.current;
        if (!slot || !measure) return;
        const check = () => {
            const room = slot.clientWidth;
            const widths = [...measure.children].map((c) => (c as HTMLElement).offsetWidth);
            const fit = widths.findIndex((w) => w <= room);
            setPick(fit === -1 ? widths.length : fit);
        };
        check();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(check);
        observer.observe(slot);
        return () => observer.disconnect();
    }, [key]);

    return (
        <span
            ref={slotRef}
            title={variants[0]}
            className={`relative flex-1 min-w-0 overflow-hidden whitespace-nowrap text-xs hidden lg:block ${tone === "warning" ? "text-fg font-medium" : "text-fg-secondary"}`}
        >
            {/* Off-flow copies of every phrasing, only there to be measured. */}
            <span ref={measureRef} aria-hidden="true" className="absolute invisible">
                {variants.map((v) => <span key={v} className="absolute whitespace-nowrap">{v}</span>)}
            </span>
            {variants[pick] ?? ""}
        </span>
    );
};

// Select's hint depends on the method: only Higra turns a click ON a black
// line into a selection of the drawing (it stops treating the lines as walls
// when every stroke sits on one), and only single-method SAM2 has candidates
// — which is also when the bar is at its most crowded.
function selectHint(segMethod: SegMethod): string[] {
    if (segMethod === "sam") {
        return [
            "Click inside an area to add · Right-click to remove · 1–3 picks a candidate · Esc clears",
            "Click adds · Right-click removes · 1–3 picks · Esc clears",
            "Right-click removes · Esc clears",
            "Esc clears",
        ];
    }
    return [
        "Click inside an area to add · Right-click to remove · Click a black line to select the drawing · Esc clears",
        "Click adds · Right-click removes · A black line selects the drawing · Esc clears",
        "Click adds · Right-click removes · Esc clears",
        "Esc clears",
    ];
}

const SizeSlider: React.FC<{ value: number; min: number; max: number; label: string; unit?: string; onChange: (n: number) => void; width: string }> = ({
    value, min, max, label, unit = "", onChange, width,
}) => (
    <label className="flex items-center gap-2 shrink-0">
        <span className="section-label">{label}</span>
        <input
            type="range"
            min={min}
            max={max}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className={width}
        />
        <span className="w-9 text-right font-mono text-xs text-fg">{value}{unit}</span>
    </label>
);

const ContextOptionsBar: React.FC<ContextOptionsBarProps> = ({
    tool,
    radius,
    onRadiusChange,
    hasActiveLayer,
    segMethod,
    onSegMethodChange,
    samCandidateScores,
    samCandidateIndex,
    onSamCandidateSelect,
    numRegions,
    onNumRegionsChange,
    autoSegMode,
    onAutoSegModeChange,
    namesText,
    onNamesTextChange,
    onProposeNames,
    namesBusy,
    namesMissing,
    lassoWidth,
    onLassoWidthChange,
    lassoContrast,
    onLassoContrastChange,
}) => (
    <div
        className="flex items-center gap-3.5 px-3 bg-surface border-b border-border text-sm text-fg-secondary shrink-0"
        style={{ height: 48 }}
    >
        <span className="font-medium text-fg shrink-0">{TOOL_LABEL[tool]}</span>

        {tool === "select" && (
            <>
                <Divider />
                <div className="flex items-center gap-3 shrink-0">
                    <span className="section-label">Method</span>
                    <div className="flex items-stretch self-stretch" role="group" aria-label="Segmentation method">
                        {METHODS.map((m) => {
                            // Compare runs BOTH, so in that mode both read as
                            // active — clicking either one drops out of
                            // Compare and back to that single method, which
                            // is the only sensible meaning of the click.
                            const active = segMethod === m.id || segMethod === "compare";
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => onSegMethodChange(m.id)}
                                    title={`Segment with ${m.label}`}
                                    className={`h-7 px-2 font-label text-[11px] font-semibold uppercase tracking-wide border-b-2 transition-colors duration-150 ease-taller
                                        ${active
                                            ? "text-fg border-b-sun"
                                            : "text-fg-secondary border-b-transparent hover:text-fg"}`}
                                >
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => onSegMethodChange(segMethod === "compare" ? "higra" : "compare")}
                    aria-pressed={segMethod === "compare"}
                    title="Run both methods and show them side by side"
                    className={`h-7 px-2.5 shrink-0 font-label text-[11px] font-semibold uppercase tracking-wide border transition-colors duration-150 ease-taller
                        ${segMethod === "compare"
                            ? "border-border-strong bg-surface-3 text-fg"
                            : "border-border text-fg-secondary hover:bg-surface-3 hover:text-fg"}`}
                >
                    Compare
                </button>

                {segMethod === "sam" && samCandidateScores && samCandidateScores.length > 0 && (
                    <>
                        <Divider />
                        <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="SAM candidate">
                            <span className="section-label">Candidate</span>
                            {samCandidateScores.map((score, i) => {
                                const active = i === samCandidateIndex;
                                return (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => onSamCandidateSelect(i)}
                                        title={`Pick candidate ${i + 1} (predicted IoU ${score.toFixed(2)}) — press ${i + 1}`}
                                        aria-pressed={active}
                                        className={`h-7 px-2 font-label text-[11px] font-semibold border transition-colors duration-150 ease-taller
                                            ${active
                                                ? "border-border-strong bg-surface-3 text-fg"
                                                : "border-border text-fg-secondary hover:bg-surface-3 hover:text-fg"}`}
                                    >
                                        {i + 1} · {score.toFixed(2)}
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                <Divider />
                <SizeSlider label="Size" value={radius} min={4} max={48} unit="px" onChange={onRadiusChange} width="w-28" />

                <Divider />
                <Hint variants={selectHint(segMethod)} />
            </>
        )}

        {(tool === "brush" || tool === "eraser") && (
            hasActiveLayer ? (
                <>
                    <Divider />
                    <SizeSlider label="Size" value={radius} min={4} max={64} unit="px" onChange={onRadiusChange} width="w-32" />
                    <Divider />
                    <Hint variants={[tool === "brush" ? "Paints onto the active layer" : "Erases from the active layer"]} />
                </>
            ) : (
                <>
                    <Divider />
                    <Hint tone="warning" variants={["Select a layer first — create one with Select → Create layer.", "Select a layer first"]} />
                </>
            )
        )}

        {tool === "lasso" && (
            <>
                <Divider />
                <SizeSlider label="Width" value={lassoWidth} min={4} max={40} unit="px" onChange={onLassoWidthChange} width="w-28" />
                <Divider />
                <SizeSlider label="Contrast" value={lassoContrast} min={0} max={100} unit="%" onChange={onLassoContrastChange} width="w-24" />
                <Divider />
                <Hint variants={["Move to trace an edge · click to fasten a point · click the first point (or double-click) to close", "Move to trace · click to fasten · click the first point to close"]} />
            </>
        )}

        {tool === "autoSegment" && (
            <>
                <Divider />
                <div className="flex items-stretch self-stretch shrink-0" role="group" aria-label="Pieces from">
                    {AUTO_SEG_MODES.map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            onClick={() => onAutoSegModeChange(m.id)}
                            title={m.title}
                            aria-pressed={autoSegMode === m.id}
                            className={`h-7 px-2 font-label text-[11px] font-semibold uppercase tracking-wide border-b-2 transition-colors duration-150 ease-taller
                                ${autoSegMode === m.id
                                    ? "text-fg border-b-sun"
                                    : "text-fg-secondary border-b-transparent hover:text-fg"}`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
                <Divider />
                {autoSegMode === "granularity" ? (
                    <>
                        <SizeSlider label="Pieces" value={numRegions} min={10} max={200} onChange={onNumRegionsChange} width="w-40" />
                        <Divider />
                        <Hint variants={["Hover to inspect a piece · click to select it · Ctrl+click adds one", "Click a piece · Ctrl+click adds", "Click a piece to select it"]} />
                    </>
                ) : (
                    <>
                        <form
                            className="flex items-center gap-2 shrink-0"
                            onSubmit={(e) => { e.preventDefault(); if (!namesBusy) onProposeNames(); }}
                        >
                            <input
                                type="text"
                                aria-label="Names"
                                value={namesText}
                                onChange={(e) => onNamesTextChange(e.target.value)}
                                placeholder="horse, wheel, shop sign"
                                spellCheck={false}
                                className="h-7 w-64 px-2 bg-surface-3 border border-border text-fg text-[13px] placeholder:text-fg-disabled focus:outline-none focus:border-border-strong"
                            />
                            <button
                                type="submit"
                                disabled={namesBusy || !namesText.trim()}
                                title="Find these names in the painting (the first run loads the models, ~20 s)"
                                className="h-7 px-2.5 font-label text-[11px] font-semibold uppercase tracking-wide border border-border text-fg-secondary hover:bg-surface-3 hover:text-fg disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 ease-taller"
                            >
                                Propose
                            </button>
                        </form>
                        <Divider />
                        {namesMissing.length > 0 ? (
                            <Hint tone="warning" variants={missingHint(namesMissing)} />
                        ) : (
                            <Hint variants={["Name what you see, in English, separated by commas · click a piece to select it · Ctrl+click adds one", "Click a piece · Ctrl+click adds", "Click a piece to select it"]} />
                        )}
                    </>
                )}
            </>
        )}

        {tool === "zoom" && (
            <>
                <Divider />
                <Hint variants={["Click to zoom in · right-click to zoom out · scroll works from any tool", "Click zooms in · right-click zooms out"]} />
            </>
        )}

        {tool === "pan" && (
            <>
                <Divider />
                <Hint variants={["Drag to pan · middle-drag works from any tool", "Drag to pan"]} />
            </>
        )}
    </div>
);

export default ContextOptionsBar;
