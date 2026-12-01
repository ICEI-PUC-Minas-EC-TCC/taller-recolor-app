// src/features/frame/BrushOverlay.tsx
// Absolute-positioned canvas stacked exactly on the image via `rect` (the
// same getContainedRect() result RecolorCanvas uses for the base/overlay
// <img>s — single source of truth, see utils/containedRect.ts). The canvas
// internal resolution is naturalWidth×naturalHeight so marking is
// pixel-exact; pointer coords are read from the canvas's own live
// getBoundingClientRect() at event time (safe now: the canvas's CSS box is
// set via explicit pixel values from `rect`, not implicit object-fit/
// max-width sizing, so there's no ambiguity left to resolve).
//
// This used to render as an opaque green/red "brush paint" preview, which
// read as painting a picture rather than making a selection (see
// docs/findings.md). It now renders as a translucent selection tint —
// fg-mark green for "add to selection" (drag), bg-mark terracotta for
// "subtract" (right-drag), matching the design system's foreground/
// background marker tokens (index.css --color-fg-mark/--color-bg-mark) —
// same underlying mechanics, different meaning conveyed visually.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ContainedRect } from "./utils/containedRect";

type PaintFn = (x: number, y: number, value: 1 | 2, radius?: number, prev?: { x: number; y: number }) => void;

interface Props {
    naturalWidth: number;
    naturalHeight: number;
    rect: ContainedRect;
    mask: Uint8ClampedArray;           // length = W*H
    onPaint: PaintFn;
    radius?: number;                    // optional brush radius
    // A backend call for these markers is still out. Shown as the "progress"
    // cursor, not "wait": marking stays live — the next stroke just queues
    // behind the answer — and the cursor is the one place the user is
    // guaranteed to be looking. The status bar carries the words and the
    // seconds; this only makes sure a multi-second SAM2 call is never silent.
    busy?: boolean;
    // The painting's drawn lines (one byte per natural pixel, non-zero = line),
    // when the method treats them specially. A click centred on a line selects
    // the drawing instead of an area — useful, but invisible until it happens,
    // and then it reads as the tool misbehaving. So hovering a line says so,
    // next to the cursor, before the click. Null = no hint.
    lines?: Uint8ClampedArray | null;
}

const LINE_HINT = "Black line · click selects the drawing";
// Lines are a fifth of a painting like these, so a label that appeared the
// instant the pointer touched one would flicker across the whole canvas.
// Like a tooltip, it waits until the pointer has been on a line this long.
const LINE_HINT_DELAY_MS = 300;
// Clear of the cursor's hotspot, so the label never sits under the pointer.
const HINT_OFFSET = 14;

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

const BrushOverlay: React.FC<Props> = ({
                                           naturalWidth,
                                           naturalHeight,
                                           rect,
                                           mask,
                                           onPaint,
                                           radius = 8,
                                           busy = false,
                                           lines = null
                                       }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    // Only the on/off of the line hint is state; its position follows the
    // pointer through the ref, so moving the mouse never re-renders anything.
    const [onLine, setOnLine] = useState(false);
    const hintRef = useRef<HTMLDivElement | null>(null);
    const hintPosRef = useRef({ left: 0, top: 0 });
    const lineTimerRef = useRef<number | null>(null);
    const overLineRef = useRef(false);

    function placeHint() {
        const el = hintRef.current;
        if (!el) return;
        el.style.left = `${hintPosRef.current.left}px`;
        el.style.top = `${hintPosRef.current.top}px`;
    }

    function updateLineHint(e: React.PointerEvent<HTMLCanvasElement>, pt: { x: number; y: number } | null) {
        const hit = !!(lines && pt && lines[pt.y * naturalWidth + pt.x]);
        const r = canvasRef.current?.getBoundingClientRect();
        if (r) {
            hintPosRef.current = {
                left: rect.x + e.clientX - r.left + HINT_OFFSET,
                top: rect.y + e.clientY - r.top + HINT_OFFSET,
            };
        }
        if (!hit) {
            hideLineHint();
        } else if (onLine) {
            placeHint();
        } else if (!overLineRef.current) {
            overLineRef.current = true;
            lineTimerRef.current = window.setTimeout(() => setOnLine(true), LINE_HINT_DELAY_MS);
        }
    }

    function hideLineHint() {
        overLineRef.current = false;
        if (lineTimerRef.current !== null) window.clearTimeout(lineTimerRef.current);
        lineTimerRef.current = null;
        setOnLine(false);
    }

    useEffect(() => () => {
        if (lineTimerRef.current !== null) window.clearTimeout(lineTimerRef.current);
    }, []);

    // The label mounts on the render after the pointer first reaches a line;
    // put it where the pointer is before it paints.
    useLayoutEffect(() => {
        if (onLine) placeHint();
    }, [onLine]);

    // Draw the mask preview whenever mask changes
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        // internal pixels = natural
        canvas.width = naturalWidth;
        canvas.height = naturalHeight;
        const ctx = canvas.getContext("2d")!;
        const im = ctx.createImageData(naturalWidth, naturalHeight);
        for (let i = 0; i < mask.length; i++) {
            const v = mask[i];
            const p = i * 4;
            if (v === 1) { // add — fg-mark green, translucent
                im.data[p+0] = 83;
                im.data[p+1] = 165;
                im.data[p+2] = 124;
                im.data[p+3] = 110;
            } else if (v === 2) { // subtract — bg-mark terracotta, translucent
                im.data[p+0] = 217;
                im.data[p+1] = 103;
                im.data[p+2] = 77;
                im.data[p+3] = 100;
            } else {
                im.data[p+3] = 0;
            }
        }
        ctx.putImageData(im, 0, 0);
    }, [mask, naturalWidth, naturalHeight]);

    // Map mouse coords (display) → (natural pixel), reading the canvas's
    // live rect at event time rather than a cached one.
    function toPixel(e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null {
        const r = canvasRef.current?.getBoundingClientRect();
        if (!r || r.width === 0 || r.height === 0) return null;
        const dispX = e.clientX - r.left;
        const dispY = e.clientY - r.top;
        if (dispX < 0 || dispY < 0 || dispX > r.width || dispY > r.height) return null;
        const scaleX = naturalWidth / r.width;
        const scaleY = naturalHeight / r.height;
        const x = Math.floor(clamp(dispX * scaleX, 0, naturalWidth - 1));
        const y = Math.floor(clamp(dispY * scaleY, 0, naturalHeight - 1));
        return { x, y };
    }

    // Painting state
    const isDownRef = useRef(false);
    const activeValRef = useRef<1 | 2>(1);
    // Last pointer position of the current drag, so a fast move paints a
    // continuous stroke from there instead of an isolated dot (pointer
    // events are sparse/coalesced under load). Cleared on pointer up so the
    // next stroke never connects back to where the previous one ended.
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);

    const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        // Middle button is reserved for panning (RecolorFrame's container
        // handles it) regardless of the active tool — don't swallow the
        // event here, let it bubble up.
        if (e.button === 1) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.button === 2) activeValRef.current = 2; else activeValRef.current = 1;
        isDownRef.current = true;
        hideLineHint();
        const pt = toPixel(e);
        if (pt) {
            onPaint(pt.x, pt.y, activeValRef.current, radius);
            lastPointRef.current = pt;
        }
    };

    const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!isDownRef.current) {
            if (lines) updateLineHint(e, toPixel(e));
            return;
        }
        e.preventDefault();
        const pt = toPixel(e);
        if (pt) {
            onPaint(pt.x, pt.y, activeValRef.current, radius, lastPointRef.current ?? undefined);
            lastPointRef.current = pt;
        }
    };

    const onLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
        hideLineHint();
        onUp(e);
    };

    const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!isDownRef.current) return;
        e.preventDefault();
        isDownRef.current = false;
        lastPointRef.current = null;
    };

    // Disable context menu (so right-click paints BG)
    useEffect(() => {
        const el = canvasRef.current;
        if (!el) return;
        const prevent = (ev: MouseEvent) => ev.preventDefault();
        el.addEventListener("contextmenu", prevent);
        return () => el.removeEventListener("contextmenu", prevent);
    }, []);

    return (
        <>
        <canvas
            ref={canvasRef}
            className="absolute pointer-events-auto"
            style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
                touchAction: "none",
                cursor: busy ? "progress" : "crosshair",
                userSelect: "none",
            }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onLeave}
        />
        {lines && onLine && (
            <div
                ref={hintRef}
                className="absolute pointer-events-none z-20 whitespace-nowrap bg-surface-3 border border-border-strong text-fg text-xs px-2 py-1 shadow-lg"
            >
                {LINE_HINT}
            </div>
        )}
        </>
    );
};

export default BrushOverlay;
