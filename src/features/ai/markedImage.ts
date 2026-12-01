// src/features/ai/markedImage.ts
// The picture GPT gets when the expert confirms "Send to GPT": the painting's
// own grey photograph with each selected area outlined and numbered -- the
// same numbers the canvas shows (Set-of-Mark, docs/revisao-ia-chat-cor.md R2).
// The model cannot see hue in a grey photograph (E19), but it can see shape,
// position and how the grey runs across an area -- the "the sign darkens to
// the bottom right" the expert points at -- and match "a 2" to the right place.
//
// Downscaled to MAX_SIDE so the image costs about a thousand input tokens.

import type { AreaSummary } from "./areas";

const MAX_SIDE = 1024;
const OUTLINE = [255, 212, 0]; // yellow: reads on any grey
const OUTLINE_DARK = [20, 20, 20];

// Pixels of `alpha` with a neighbour outside the area, within `r` pixels.
function edgeMask(alpha: Uint8ClampedArray, w: number, h: number, r: number): Uint8Array {
    const edge = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!alpha[i]) continue;
            const isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1
                || !alpha[i - 1] || !alpha[i + 1] || !alpha[i - w] || !alpha[i + w];
            if (!isEdge) continue;
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const xx = x + dx, yy = y + dy;
                    if (xx >= 0 && yy >= 0 && xx < w && yy < h) edge[yy * w + xx] = 1;
                }
            }
        }
    }
    return edge;
}

export function markedImageDataUrl(
    base: ImageData,
    areas: (AreaSummary & { alpha: Uint8ClampedArray })[],
): string | null {
    const { width: w, height: h } = base;
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const r = Math.max(1, Math.round(1 / scale));
    const px = new Uint8ClampedArray(base.data);
    for (const a of areas) {
        const inner = edgeMask(a.alpha, w, h, r);
        const outer = edgeMask(a.alpha, w, h, r * 2);
        for (let i = 0; i < inner.length; i++) {
            const c = inner[i] ? OUTLINE : outer[i] ? OUTLINE_DARK : null;
            if (!c) continue;
            px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = 255;
        }
    }
    const full = document.createElement("canvas");
    full.width = w; full.height = h;
    const fctx = full.getContext("2d");
    if (!fctx) return null;
    fctx.putImageData(new ImageData(px, w, h), 0, 0);

    const out = document.createElement("canvas");
    out.width = Math.round(w * scale); out.height = Math.round(h * scale);
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(full, 0, 0, out.width, out.height);
    const radius = Math.max(10, Math.round(Math.max(out.width, out.height) / 60));
    ctx.font = `bold ${Math.round(radius * 1.2)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const a of areas) {
        const x = a.anchor.x * scale, y = a.anchor.y * scale;
        ctx.fillStyle = "rgb(255,212,0)";
        ctx.strokeStyle = "rgb(20,20,20)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "rgb(20,20,20)";
        ctx.fillText(String(a.n), x, y + 1);
    }
    return out.toDataURL("image/jpeg", 0.85);
}
