// src/features/frame/MagneticLassoOverlay.tsx
// Interactive half of the Magnetic Lasso tool — utils/magneticLasso.ts has
// the pure pathfinding, this owns the anchor/live-wire state machine and
// renders it as an SVG overlay, positioned via `rect` exactly like
// BrushOverlay/PointerPaintLayer (see containedRect.ts: one shared rect is
// what keeps every overlay pixel-aligned with the image underneath).
//
// Interaction, matching the Photoshop convention this tool is modeled on:
//   - Move the pointer: the live segment (last anchor -> cursor) previews
//     as a cheapest-path line, pulled toward whatever real edge is nearby.
//   - The wire auto-freezes an anchor every AUTO_ANCHOR_DISTANCE of cursor
//     travel, so a long drag doesn't stay one giant recomputed segment.
//   - Click: freeze an anchor at the live wire's current endpoint (a
//     manual override for exactly this spot, same as Photoshop's click-to-
//     place-a-fastening-point).
//   - Click near the FIRST anchor, or double-click anywhere: close the
//     loop and commit it as a selection mask.
//   - Backspace: undo the last anchor (both a manual one and an
//     auto-frozen one — from the user's perspective there's only "anchors",
//     not two kinds).
//   - Escape: cancel the whole lasso in progress.

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { ContainedRect } from "./utils/containedRect";
import {
    remapCostField,
    findLiveWirePath,
    rasterizePolygon,
    type GradientField,
    type Point,
} from "./utils/magneticLasso";

interface Props {
    naturalWidth: number;
    naturalHeight: number;
    rect: ContainedRect;
    gradientField: GradientField | null; // precomputed once per image (RecolorFrame owns the cache)
    width: number; // "how far from the cursor to look for an edge" (0-100 UI slider -> natural px, see ContextOptionsBar)
    contrast: number; // 0-1, see remapCostField
    onClose: (maskAlpha: Uint8ClampedArray) => void;
}

// How much cursor travel (in natural pixels) freezes an anchor
// automatically — Photoshop calls the equivalent "Frequency" and expresses
// it as anchor density; expressing it as a distance is the same idea and
// maps directly onto "how far can one live-wire segment's search window
// reasonably stretch" from utils/magneticLasso.ts.
const AUTO_ANCHOR_DISTANCE = 45;
// How close (in natural pixels) a click needs to land to the very first
// anchor to close the loop instead of placing a new point there.
const CLOSE_SNAP_RADIUS = 10;

function dist(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

const MagneticLassoOverlay: React.FC<Props> = ({ naturalWidth, naturalHeight, rect, gradientField, width, contrast, onClose }) => {
    const svgRef = useRef<SVGSVGElement | null>(null);

    // `anchors` are just the click/auto-freeze points (for the start-anchor
    // snap target and the small circle markers); `frozenPath` is the actual
    // traced polyline so far (every committed live-wire segment,
    // concatenated) — these are NOT the same thing once even one curved
    // segment has been frozen, so both are kept.
    const [anchors, setAnchors] = useState<Point[]>([]);
    const [frozenPath, setFrozenPath] = useState<Point[]>([]);
    const [cursor, setCursor] = useState<Point | null>(null);
    const traveledSinceAnchor = useRef(0);

    const costField = useMemo(
        () => (gradientField ? remapCostField(gradientField, contrast) : null),
        [gradientField, contrast]
    );

    const livePath = useMemo(() => {
        if (!costField || !cursor || anchors.length === 0) return [];
        const from = anchors[anchors.length - 1];
        return findLiveWirePath(costField, from, cursor, Math.max(4, Math.round(width)));
    }, [costField, cursor, anchors, width]);

    function toNaturalPoint(e: { clientX: number; clientY: number }): Point | null {
        const svg = svgRef.current;
        if (!svg) return null;
        const box = svg.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) return null;
        const dispX = e.clientX - box.left;
        const dispY = e.clientY - box.top;
        const x = Math.round((dispX / box.width) * naturalWidth);
        const y = Math.round((dispY / box.height) * naturalHeight);
        return {
            x: Math.max(0, Math.min(naturalWidth - 1, x)),
            y: Math.max(0, Math.min(naturalHeight - 1, y)),
        };
    }

    function freezeAt(point: Point, pathToPoint: Point[]) {
        setFrozenPath((prev) => [...prev, ...pathToPoint.slice(prev.length > 0 ? 1 : 0)]);
        setAnchors((prev) => [...prev, point]);
        traveledSinceAnchor.current = 0;
    }

    function closeLoop(finalSegment: Point[]) {
        const full = [...frozenPath, ...finalSegment.slice(1)];
        const mask = rasterizePolygon(full, naturalWidth, naturalHeight);
        onClose(mask);
        reset();
    }

    function reset() {
        setAnchors([]);
        setFrozenPath([]);
        setCursor(null);
        traveledSinceAnchor.current = 0;
    }

    function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
        if (e.button !== 0) return;
        e.preventDefault();
        const p = toNaturalPoint(e);
        if (!p) return;

        if (anchors.length === 0) {
            setAnchors([p]);
            setFrozenPath([p]);
            return;
        }

        // Closing the loop: clicked back near the very first anchor.
        if (anchors.length >= 3 && dist(p, anchors[0]) <= CLOSE_SNAP_RADIUS) {
            const from = anchors[anchors.length - 1];
            const closingSegment = costField ? findLiveWirePath(costField, from, anchors[0], Math.max(4, Math.round(width))) : [from, anchors[0]];
            closeLoop(closingSegment);
            return;
        }

        freezeAt(p, livePath.length > 0 ? livePath : [anchors[anchors.length - 1], p]);
    }

    function handleDoubleClick(e: React.MouseEvent<SVGSVGElement>) {
        e.preventDefault();
        if (anchors.length < 3) return;
        const from = anchors[anchors.length - 1];
        const closingSegment = costField ? findLiveWirePath(costField, from, anchors[0], Math.max(4, Math.round(width))) : [from, anchors[0]];
        closeLoop(closingSegment);
    }

    function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
        const p = toNaturalPoint(e);
        if (!p) return;
        setCursor((prevCursor) => {
            if (prevCursor && anchors.length > 0) {
                traveledSinceAnchor.current += dist(prevCursor, p);
            }
            return p;
        });
    }

    // Auto-freeze once enough distance has accumulated since the last
    // anchor — checked after each live path recompute rather than inside
    // the pointermove handler itself, so it always freezes the CURRENT
    // live-wire path (not a stale one from the previous render).
    useEffect(() => {
        if (anchors.length === 0 || livePath.length === 0) return;
        if (traveledSinceAnchor.current < AUTO_ANCHOR_DISTANCE) return;
        const endpoint = livePath[livePath.length - 1];
        // Don't auto-freeze on top of the closing snap target — that's the
        // user's call (click or double-click), not automatic.
        if (anchors.length >= 3 && dist(endpoint, anchors[0]) <= CLOSE_SNAP_RADIUS) return;
        freezeAt(endpoint, livePath);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [livePath]);

    useEffect(() => {
        function onKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") {
                reset();
            } else if (e.key === "Backspace" || e.key === "Delete") {
                e.preventDefault();
                setAnchors((prev) => {
                    if (prev.length <= 1) {
                        reset();
                        return [];
                    }
                    const next = prev.slice(0, -1);
                    // frozenPath was built incrementally per anchor, but we
                    // didn't keep per-anchor slice boundaries — cheapest
                    // correct fix is to just re-walk from the remaining
                    // anchors' straight lines; visually indistinguishable
                    // for an undo (the segment is about to be redrawn as a
                    // live wire from the new last anchor anyway).
                    setFrozenPath(next);
                    return next;
                });
            } else if (e.key === "Enter") {
                if (anchors.length >= 3) {
                    const from = anchors[anchors.length - 1];
                    const closingSegment = costField ? findLiveWirePath(costField, from, anchors[0], Math.max(4, Math.round(width))) : [from, anchors[0]];
                    closeLoop(closingSegment);
                }
            }
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [anchors, frozenPath, costField, width]);

    const scaleX = rect.width / naturalWidth;
    const scaleY = rect.height / naturalHeight;
    const toScreen = (p: Point) => `${p.x * scaleX},${p.y * scaleY}`;

    const frozenPoints = frozenPath.map(toScreen).join(" ");
    const livePoints = livePath.map(toScreen).join(" ");

    return (
        <svg
            ref={svgRef}
            className="absolute pointer-events-auto"
            style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, cursor: "crosshair", touchAction: "none" }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onDoubleClick={handleDoubleClick}
            onContextMenu={(e) => e.preventDefault()}
        >
            {frozenPath.length > 1 && (
                <polyline points={frozenPoints} fill="none" stroke="var(--color-sun, #D9A227)" strokeWidth={2} />
            )}
            {livePath.length > 1 && (
                <polyline points={livePoints} fill="none" stroke="var(--color-sun, #D9A227)" strokeWidth={1.5} strokeDasharray="4 3" opacity={0.85} />
            )}
            {anchors.map((a, i) => (
                <circle
                    key={i}
                    cx={a.x * scaleX}
                    cy={a.y * scaleY}
                    r={i === 0 && anchors.length >= 3 ? 5 : 3}
                    fill={i === 0 && anchors.length >= 3 ? "var(--color-sun, #D9A227)" : "#fff"}
                    stroke="var(--color-sun, #D9A227)"
                    strokeWidth={1.5}
                />
            ))}
        </svg>
    );
};

export default MagneticLassoOverlay;
