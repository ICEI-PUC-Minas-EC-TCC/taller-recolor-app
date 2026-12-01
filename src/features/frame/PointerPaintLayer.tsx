// src/features/frame/PointerPaintLayer.tsx
// Invisible pointer-capture surface for tools that paint directly onto a
// Layer's mask (Brush/Eraser) rather than the segmentation marker mask (see
// BrushOverlay.tsx for that — different data, different downstream effect).
// Unlike BrushOverlay, this renders no preview pixels of its own: editing the
// active layer's maskAlpha already re-triggers RecolorFrame's composite
// canvas effect, so the recolored result appearing/disappearing under the
// cursor IS the live preview.
//
// Only the left button paints here — middle button is left unhandled (no
// preventDefault/stopPropagation) so it bubbles up to RecolorFrame's
// container, which uses it for panning regardless of the active tool.

import React, { useRef } from "react";
import type { ContainedRect } from "./utils/containedRect";

interface Props {
    naturalWidth: number;
    naturalHeight: number;
    rect: ContainedRect;
    // `prev` is the previous position in the same drag (absent on the first
    // press), so the receiver can paint a continuous stroke rather than an
    // isolated dot — see utils/paintMask.ts paintStroke.
    onPaint: (x: number, y: number, prev?: { x: number; y: number }) => void;
    // Optional hover reporting, used by Auto Segment to tint the region
    // under the cursor. Only fires when NOT dragging — during a drag the
    // pointer belongs to onPaint.
    onHover?: (x: number, y: number) => void;
    onHoverEnd?: () => void;
    cursor?: string;
}

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

const PointerPaintLayer: React.FC<Props> = ({ naturalWidth, naturalHeight, rect, onPaint, onHover, onHoverEnd, cursor = "crosshair" }) => {
    const elRef = useRef<HTMLDivElement | null>(null);
    const isDownRef = useRef(false);
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);

    function toPixel(e: React.PointerEvent<HTMLDivElement>): { x: number; y: number } | null {
        const r = elRef.current?.getBoundingClientRect();
        if (!r || r.width === 0 || r.height === 0) return null;
        const dispX = e.clientX - r.left;
        const dispY = e.clientY - r.top;
        if (dispX < 0 || dispY < 0 || dispX > r.width || dispY > r.height) return null;
        const x = Math.floor(clamp((dispX / r.width) * naturalWidth, 0, naturalWidth - 1));
        const y = Math.floor(clamp((dispY / r.height) * naturalHeight, 0, naturalHeight - 1));
        return { x, y };
    }

    const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        isDownRef.current = true;
        const pt = toPixel(e);
        if (pt) {
            onPaint(pt.x, pt.y);
            lastPointRef.current = pt;
        }
    };

    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDownRef.current) {
            if (onHover) {
                const hoverPt = toPixel(e);
                if (hoverPt) onHover(hoverPt.x, hoverPt.y);
            }
            return;
        }
        e.preventDefault();
        const pt = toPixel(e);
        if (pt) {
            onPaint(pt.x, pt.y, lastPointRef.current ?? undefined);
            lastPointRef.current = pt;
        }
    };

    const onUp = () => {
        isDownRef.current = false;
        lastPointRef.current = null;
    };

    const onLeave = () => {
        onUp();
        onHoverEnd?.();
    };

    return (
        <div
            ref={elRef}
            className="absolute pointer-events-auto"
            style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
                touchAction: "none",
                cursor,
                userSelect: "none",
            }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onLeave}
        />
    );
};

export default PointerPaintLayer;
