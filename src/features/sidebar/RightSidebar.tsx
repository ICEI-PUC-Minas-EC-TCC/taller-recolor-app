// src/features/sidebar/RightSidebar.tsx
// The Inspector (design doc §8.6), 320px — now a single CONTEXTUAL column
// instead of four tabs (Properties / Layers / Palette / Reference).
//
// Why the tabs went away: they turned one panel into four small apps and
// made the user navigate their own software. Worse, most of the time three
// of the four had nothing to show, so a third of the window's width was
// spent on "No layers yet." and "No active layer." — the two states the
// panel was in for the entire beginning of every session. Tabs also forced
// a choice the user should never have to make: the colour of the region you
// just selected and the list it went into are the same thought, and they
// were one click apart.
//
// The rule here now: a block is present exactly when it has something to
// say, in the order the work happens — what you opened, what you have
// selected, the layer that came out of it, the stack of layers, and the
// reference you are scoring against. Nothing renders an empty state.
//
// One exception, the user's call (2026-10-14): the AI colour assistant has
// its own tab. A conversation is a different kind of work from the column
// above -- it grows, scrolls, and wants the full height -- and squeezed in
// as one more block it read as out of place. "Colour" is still the one
// contextual column; the tab bar exists only when the assistant does.

import React, { useState } from "react";
import { MdLayersClear, MdFileDownload } from "react-icons/md";
import Section from "./Section";
import ImageSection from "./ImageSection";
import SelectionSection from "./SelectionSection";
import LayersSection from "./LayersSection";
import ReferenceSection, { type ReferenceResult } from "./ReferenceSection";
import AiSection from "@/features/ai/AiSection";
import type { Layer, SelectionInfo } from "@/types/app";
type LayerMethod = Layer["method"];

interface RightSidebarProps {
    imageName?: string;
    imageWidth?: number;
    imageHeight?: number;
    /** Live selection reported by RecolorFrame, or null when there is none. */
    selection: SelectionInfo | null;
    onCreateLayer: () => void;
    onClearSelection: () => void;
    layers: Layer[];
    activeLayerId: string | null;
    onSelectLayer: (id: string) => void;
    onToggleLayerVisibility: (id: string) => void;
    onRemoveLayer: (id: string) => void;
    onRenameLayer: (id: string, name: string) => void;
    onSelectColor: (hex: string) => void;
    onIntensityChange: (intensity: number) => void;
    onMethodChange: (method: LayerMethod) => void;
    onRampLowlightChange: (hex: string) => void;
    onRampHighlightChange: (hex: string) => void;
    onRemoveGradient?: () => void;
    referenceName?: string;
    referenceResult: ReferenceResult;
    onLoadReference: () => void;
    onClearReference: () => void;
    onBake?: () => void;
    canBake?: boolean;
    onExport?: () => void;
    canExport?: boolean;
    // The AI colour assistant; absent outside the desktop app.
    ai?: React.ComponentProps<typeof AiSection> & { costUsd: number };
}

const RightSidebar: React.FC<RightSidebarProps> = ({
    imageName,
    imageWidth,
    imageHeight,
    selection,
    onCreateLayer,
    onClearSelection,
    layers,
    activeLayerId,
    onSelectLayer,
    onToggleLayerVisibility,
    onRemoveLayer,
    onRenameLayer,
    onSelectColor,
    onIntensityChange,
    onMethodChange,
    onRampLowlightChange,
    onRampHighlightChange,
    onRemoveGradient,
    referenceName,
    referenceResult,
    onLoadReference,
    onClearReference,
    onBake,
    canBake,
    onExport,
    canExport,
    ai,
}) => {
    const [tab, setTab] = useState<"colour" | "assistant">("colour");
    const showAssistant = !!ai && tab === "assistant";
    return (
        <aside className="bg-surface-2 border-l border-border flex flex-col shrink-0" style={{ width: 320 }}>
            {ai && (
                <div className="flex items-stretch h-10 px-4 gap-4 border-b border-border-subtle shrink-0" role="tablist" aria-label="Inspector">
                    {([["colour", "Colour"], ["assistant", "Assistant"]] as const).map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={tab === id}
                            onClick={() => setTab(id)}
                            className={`font-label text-[11px] font-semibold uppercase tracking-wide border-b-2 transition-colors duration-150 ease-taller
                                ${tab === id ? "text-fg border-b-sun" : "text-fg-secondary border-b-transparent hover:text-fg"}`}
                        >
                            {label}
                        </button>
                    ))}
                    {ai.costUsd > 0 && (
                        <span className="ml-auto self-center font-mono text-[11px] text-fg-secondary" title="Spent on GPT in this session">
                            US$ {ai.costUsd.toFixed(3)}
                        </span>
                    )}
                </div>
            )}
            {/* Kept mounted while the Colour tab is open: hiding it must not
                drop a half-typed message or a card's Proposed/Taller choice. */}
            {ai && (
                <div className={`flex-1 min-h-0 flex-col p-4 ${showAssistant ? "flex" : "hidden"}`} role="tabpanel" aria-label="Assistant">
                    <AiSection {...ai} />
                </div>
            )}
            <div className={`flex-1 overflow-y-auto ${showAssistant ? "hidden" : ""}`} role={ai ? "tabpanel" : undefined} aria-label={ai ? "Colour" : undefined}>
                <Section title="Image" first>
                    <ImageSection imageName={imageName} width={imageWidth} height={imageHeight} />
                </Section>

                {selection && (
                    <Section title="Selection" aside={selection.method} transient>
                        <SelectionSection
                            selection={selection}
                            onCreateLayer={onCreateLayer}
                            onClear={onClearSelection}
                        />
                    </Section>
                )}

                {layers.length > 0 && (
                    <Section title="Layers" aside={layers.length}>
                        <LayersSection
                            layers={layers}
                            activeLayerId={activeLayerId}
                            onSelectLayer={onSelectLayer}
                            onToggleVisibility={onToggleLayerVisibility}
                            onRemoveLayer={onRemoveLayer}
                            onRenameLayer={onRenameLayer}
                            onSelectColor={onSelectColor}
                            onIntensityChange={onIntensityChange}
                            onMethodChange={onMethodChange}
                            onRampLowlightChange={onRampLowlightChange}
                            onRampHighlightChange={onRampHighlightChange}
                            onRemoveGradient={onRemoveGradient}
                        />
                    </Section>
                )}

                <Section title="Reference">
                    <ReferenceSection
                        referenceName={referenceName}
                        result={referenceResult}
                        onLoadReference={onLoadReference}
                        onClearReference={onClearReference}
                    />
                </Section>
            </div>

            {/* Document-level actions — moved here from the titlebar (that
                bar is the window's own drag region now, and Bake/Export are
                per-document, not window chrome). Export keeps its ochre:
                it is the product of the entire application, and now that
                the tools and tabs have given theirs up, it reads as the
                one thing on screen you are being invited to do. */}
            <div className="flex gap-2 p-4 border-t border-border-subtle shrink-0">
                <button
                    type="button"
                    onClick={onBake}
                    disabled={!canBake}
                    title={canBake ? "Flatten layers into the image" : "No layers to bake yet"}
                    className="flex-1 h-9 flex items-center justify-center gap-1.5 text-sm font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 disabled:opacity-30 disabled:cursor-not-allowed transition-colors duration-100 ease-taller"
                >
                    <MdLayersClear className="text-base" />
                    Bake
                </button>
                <button
                    type="button"
                    onClick={onExport}
                    disabled={!canExport}
                    title={canExport ? "Save the flattened image to a file" : "Open an image first"}
                    className="flex-1 h-9 flex items-center justify-center gap-1.5 text-sm font-semibold text-ink bg-sun hover:bg-sun-hover active:bg-sun-pressed disabled:opacity-30 disabled:cursor-not-allowed disabled:bg-surface-3 disabled:text-fg-disabled transition-colors duration-100 ease-taller"
                >
                    <MdFileDownload className="text-base" />
                    Export
                </button>
            </div>
        </aside>
    );
};

export default RightSidebar;
