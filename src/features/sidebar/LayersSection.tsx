// src/features/sidebar/LayersSection.tsx
// The layer stack — one row per committed selection, and (for whichever one
// is active) its own controls expanded directly underneath it: an
// accordion, not two separate panels for "the list" and "the thing I'm
// editing" (see LayerSection.tsx's header for why that split read as
// unnatural — the same information split across two places on the screen
// that both had to be scanned together). Clicking a row makes it active,
// which is also what expands it; the eye toggles visibility in the
// composite; the trash removes it; double-clicking the name renames it.
//
// No empty state here any more: RightSidebar simply doesn't render this
// block when there are no layers, instead of spending a third of the
// screen's width saying "No layers yet."

import React, { useState } from "react";
import { MdVisibility, MdVisibilityOff, MdDeleteOutline } from "react-icons/md";
import type { Layer } from "@/types/app";
import LayerSection from "./LayerSection";

interface LayersSectionProps {
    layers: Layer[];
    activeLayerId: string | null;
    onSelectLayer: (id: string) => void;
    onToggleVisibility: (id: string) => void;
    onRemoveLayer: (id: string) => void;
    onRenameLayer: (id: string, name: string) => void;
    onSelectColor: (hex: string) => void;
    onIntensityChange: (intensity: number) => void;
    onMethodChange: (method: Layer["method"]) => void;
    onRampLowlightChange: (hex: string) => void;
    onRampHighlightChange: (hex: string) => void;
    onRemoveGradient?: () => void;
}

function describeSource(source: NonNullable<Layer["source"]>): string {
    if (source.origin === "region") return `${source.method} · auto region`;
    return `${source.method} · ${source.marks} mark${source.marks === 1 ? "" : "s"}`;
}

const LayersSection: React.FC<LayersSectionProps> = ({
    layers,
    activeLayerId,
    onSelectLayer,
    onToggleVisibility,
    onRemoveLayer,
    onRenameLayer,
    onSelectColor,
    onIntensityChange,
    onMethodChange,
    onRampLowlightChange,
    onRampHighlightChange,
    onRemoveGradient,
}) => {
    // Which layer's name is currently an editable text field, and its
    // in-progress draft — local, not lifted, since nothing outside this
    // list needs to know a rename is mid-edit.
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [draftName, setDraftName] = useState("");

    function startRename(layer: Layer) {
        setRenamingId(layer.id);
        setDraftName(layer.name);
    }

    function commitRename() {
        if (renamingId && draftName.trim()) onRenameLayer(renamingId, draftName.trim());
        setRenamingId(null);
    }

    return (
        <ul className="flex flex-col">
            {/* Newest first: the layer you just made is the one you are working
                on, and it used to appear at the bottom of a growing list. */}
            {[...layers].reverse().map((layer) => {
                const isActive = layer.id === activeLayerId;
                return (
                    <li key={layer.id} className="flex flex-col">
                        <div
                            onClick={() => onSelectLayer(layer.id)}
                            className={`group flex items-center gap-2.5 h-9 pl-1.5 pr-1 cursor-pointer border-l-2 transition-colors duration-150 ease-taller
                                ${isActive
                                    ? "bg-surface-3 border-l-sun"
                                    : "border-l-transparent hover:bg-white/[0.04]"}`}
                        >
                            <span
                                className="w-3.5 h-3.5 border border-border shrink-0"
                                style={{ backgroundColor: layer.color, opacity: layer.visible ? 1 : 0.35 }}
                            />

                            {renamingId === layer.id ? (
                                <input
                                    autoFocus
                                    // Select the existing name on entry, same
                                    // convention Explorer/Finder use for a
                                    // rename field — without it, the cursor
                                    // just lands at the end and typing
                                    // APPENDS instead of replacing, which is
                                    // exactly backwards from what starting a
                                    // rename should feel like.
                                    onFocus={(e) => e.target.select()}
                                    value={draftName}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => setDraftName(e.target.value)}
                                    onBlur={commitRename}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") commitRename();
                                        if (e.key === "Escape") setRenamingId(null);
                                    }}
                                    className="flex-1 min-w-0 h-6 px-1 bg-bg text-[13px] text-fg border border-border-strong focus:outline-none focus:border-sun"
                                />
                            ) : (
                                <span
                                    onDoubleClick={(e) => { e.stopPropagation(); startRename(layer); }}
                                    title="Double-click to rename"
                                    className={`flex-1 min-w-0 text-[13px] truncate ${layer.visible ? "text-fg" : "text-fg-disabled"}`}
                                >
                                    {layer.name}
                                </span>
                            )}

                            <button
                                type="button"
                                title="Remove layer"
                                onClick={(e) => { e.stopPropagation(); onRemoveLayer(layer.id); }}
                                className="w-6 h-6 flex items-center justify-center text-fg-secondary opacity-0 group-hover:opacity-100 hover:text-danger shrink-0 transition-opacity duration-100 ease-taller"
                            >
                                <MdDeleteOutline className="text-base" />
                            </button>

                            <button
                                type="button"
                                title={layer.visible ? "Hide layer" : "Show layer"}
                                onClick={(e) => { e.stopPropagation(); onToggleVisibility(layer.id); }}
                                className={`w-6 h-6 flex items-center justify-center shrink-0 transition-colors duration-100 ease-taller
                                    ${layer.visible ? "text-fg-secondary hover:text-fg" : "text-fg-disabled hover:text-fg-secondary"}`}
                            >
                                {layer.visible ? <MdVisibility className="text-base" /> : <MdVisibilityOff className="text-base" />}
                            </button>
                        </div>

                        {isActive && (
                            <div className="pl-1.5 pr-1 pt-3 pb-4 border-l-2 border-l-sun">
                                {layer.source && (
                                    <div className="font-mono text-[11px] text-fg-secondary mb-3">
                                        {describeSource(layer.source)}
                                    </div>
                                )}
                                <LayerSection
                                    activeLayer={layer}
                                    onSelectColor={onSelectColor}
                                    onIntensityChange={onIntensityChange}
                                    onMethodChange={onMethodChange}
                                    onRampLowlightChange={onRampLowlightChange}
                                    onRampHighlightChange={onRampHighlightChange}
                                    onRemoveGradient={onRemoveGradient}
                                />
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
};

export default LayersSection;
