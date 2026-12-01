// src/features/frame/StatusBar.tsx
// 28px bottom bar (design doc §8, §9.3). Zoom is real (drives RecolorFrame's
// scale), not decorative.
//
// The middle slot is new and is the reason the canvas got quieter: what the
// backend is doing ("Segmenting · Higra", "2048 regions · 1.8 s") used to be
// either a floating card sitting on top of the painting or nothing at all.
// A status bar is exactly the right place for technical state — permanently
// available, permanently out of the way, and never covering the work.

import React from "react";
import { MdRemove, MdAdd, MdFitScreen } from "react-icons/md";

interface StatusBarProps {
    naturalWidth: number;
    naturalHeight: number;
    status: { text: string; busy: boolean } | null;
    zoomPct: number;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onZoomFit: () => void;
    onZoom100: () => void;
}

const StatusBar: React.FC<StatusBarProps> = ({
    naturalWidth,
    naturalHeight,
    status,
    zoomPct,
    onZoomIn,
    onZoomOut,
    onZoomFit,
    onZoom100,
}) => (
    <div
        className="flex items-center gap-4 px-3 bg-surface border-t border-border text-xs text-fg-secondary font-mono shrink-0"
        style={{ height: 28 }}
    >
        <span className="shrink-0">
            {naturalWidth} × {naturalHeight}
        </span>
        <span className="shrink-0 text-fg-disabled">RGB</span>

        {status && (
            <span className="flex items-center gap-1.5 min-w-0 truncate">
                <span
                    className={`w-1.5 h-1.5 shrink-0 rounded-full ${status.busy ? "bg-sun animate-pulse" : "bg-success"}`}
                    aria-hidden
                />
                <span className="truncate">{status.text}</span>
            </span>
        )}

        <div className="flex-1 min-w-0" />

        <div className="flex items-center gap-0.5 shrink-0">
            <button type="button" onClick={onZoomOut} title="Zoom out" className="w-6 h-6 flex items-center justify-center hover:bg-white/[0.06] hover:text-fg transition-colors duration-100 ease-taller">
                <MdRemove />
            </button>
            <button type="button" onClick={onZoom100} title="100%" className="px-1.5 h-6 min-w-[3.25rem] text-center text-fg hover:bg-white/[0.06] transition-colors duration-100 ease-taller">
                {zoomPct}%
            </button>
            <button type="button" onClick={onZoomIn} title="Zoom in" className="w-6 h-6 flex items-center justify-center hover:bg-white/[0.06] hover:text-fg transition-colors duration-100 ease-taller">
                <MdAdd />
            </button>
            <button type="button" onClick={onZoomFit} title="Fit to frame" className="ml-1 h-6 px-2 flex items-center gap-1 hover:bg-white/[0.06] hover:text-fg transition-colors duration-100 ease-taller">
                <MdFitScreen />
                <span className="font-label text-[10px] font-semibold uppercase tracking-wide">Fit</span>
            </button>
        </div>
    </div>
);

export default StatusBar;
