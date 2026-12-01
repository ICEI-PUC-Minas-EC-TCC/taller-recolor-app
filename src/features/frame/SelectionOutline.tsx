// src/features/frame/SelectionOutline.tsx
// A two-tone edge around the current selection: light just inside it, dark
// just outside it.
//
// The selection used to be shown only as a translucent ocean-blue tint, and
// on a black-and-white painting that fails exactly where it matters: over a
// mid grey the tint has almost no contrast, and driving the app with
// Playwright left an 831 px selection that was practically invisible. An edge
// made of a light and a dark ring reads against any grey, because whichever
// ring matches the paint the other one does not.
//
// The edge is found at SCREEN resolution, not the painting's: at "fit" zoom a
// 2000 px painting is shown at ~800 px, and a one-pixel ring drawn at full
// resolution would be averaged away by the downscale. Each screen pixel is
// "selected" if ANY painting pixel under it is (a max-pool, not a sample), so
// a thin selection — a line, a sun ray — never breaks up into dashes. When
// zoomed in past 1:1 the painting's own pixels are used and shown crisp.

import React, { useEffect, useRef } from "react";
import type { ContainedRect } from "./utils/containedRect";

interface Props {
    alpha: Uint8ClampedArray | null; // one byte per natural pixel, non-zero = selected
    naturalWidth: number;
    naturalHeight: number;
    rect: ContainedRect;
}

const INSIDE_RGBA = [255, 255, 255, 235] as const;
const OUTSIDE_RGBA = [0, 0, 0, 215] as const;

// Max-pool the selection down to w×h.
function poolMask(alpha: Uint8ClampedArray, nw: number, nh: number, w: number, h: number): Uint8Array {
    const out = new Uint8Array(w * h);
    if (w === nw && h === nh) {
        for (let i = 0; i < out.length; i++) out[i] = alpha[i] ? 1 : 0;
        return out;
    }
    const sx = w / nw;
    const sy = h / nh;
    for (let y = 0; y < nh; y++) {
        const row = Math.min(h - 1, Math.floor(y * sy)) * w;
        const base = y * nw;
        for (let x = 0; x < nw; x++) {
            if (alpha[base + x]) out[row + Math.min(w - 1, Math.floor(x * sx))] = 1;
        }
    }
    return out;
}

const SelectionOutline: React.FC<Props> = ({ alpha, naturalWidth, naturalHeight, rect }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    // CSS pixels, deliberately not device pixels: each ring is one CSS pixel
    // wide, which on a high-density screen would otherwise shrink to a hairline.
    const scale = Math.min(1, rect.width / naturalWidth);
    const w = Math.max(1, Math.round(naturalWidth * scale));
    const h = Math.max(1, Math.round(naturalHeight * scale));

    // Depends on the output size, not on `rect` itself: panning moves the
    // canvas (CSS below) without recomputing anything.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;
        if (!alpha) {
            ctx.clearRect(0, 0, w, h);
            return;
        }
        const m = poolMask(alpha, naturalWidth, naturalHeight, w, h);
        const im = ctx.createImageData(w, h);
        const d = im.data;
        const paint = (i: number, c: readonly number[]) => {
            const p = i * 4;
            d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = c[3];
        };
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                const v = m[i];
                // A 4-neighbour of the other kind makes this pixel an edge.
                // The image border counts as "outside", so a selection that
                // touches the edge of the painting is still closed.
                const up = y > 0 ? m[i - w] : 0;
                const down = y < h - 1 ? m[i + w] : 0;
                const left = x > 0 ? m[i - 1] : 0;
                const right = x < w - 1 ? m[i + 1] : 0;
                if (v) {
                    if (!up || !down || !left || !right) paint(i, INSIDE_RGBA);
                } else if (up || down || left || right) {
                    paint(i, OUTSIDE_RGBA);
                }
            }
        }
        ctx.putImageData(im, 0, 0);
    }, [alpha, naturalWidth, naturalHeight, w, h]);

    return (
        <canvas
            ref={canvasRef}
            className="absolute pointer-events-none"
            style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
                // Only upscaled when zoomed in past 1:1 — keep the ring crisp
                // instead of smearing it into a grey halo.
                imageRendering: scale >= 1 ? "pixelated" : "auto",
            }}
        />
    );
};

export default SelectionOutline;
