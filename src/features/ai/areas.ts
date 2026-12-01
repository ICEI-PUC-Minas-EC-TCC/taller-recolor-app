// src/features/ai/areas.ts
// The expert's selected areas, as the language model reads them: a numbered
// list -- where each area is, how big, how dark -- so "a 1 é vermelha e a 2
// verde" or "a de cima" can be resolved against what the expert actually
// clicked. The same numbers are drawn on the canvas (Set-of-Mark:
// docs/revisao-ia-chat-cor.md, R2), and on the grey photo GPT gets when the
// expert confirms a request (markedImage.ts); the local chat model reads
// only this text.

export interface AreaSummary {
    n: number;
    // Where to draw the number: a pixel of the area near its centre of mass
    // (the centroid itself can fall outside a curved area).
    anchor: { x: number; y: number };
    fraction: number;
    description: string;
}

const COLS = ["à esquerda", "ao centro", "à direita"];
const ROWS = ["no alto", "no meio", "embaixo"];

export function summarizeArea(
    n: number,
    alpha: Uint8ClampedArray,
    width: number,
    height: number,
    basePixels: Uint8ClampedArray | null
): AreaSummary | null {
    let count = 0, sx = 0, sy = 0, lum = 0;
    for (let i = 0; i < alpha.length; i++) {
        if (!alpha[i]) continue;
        const x = i % width, y = (i / width) | 0;
        count++; sx += x; sy += y;
        if (basePixels) {
            const p = i * 4;
            lum += 0.299 * basePixels[p] + 0.587 * basePixels[p + 1] + 0.114 * basePixels[p + 2];
        }
    }
    if (!count) return null;
    const cx = sx / count, cy = sy / count;
    // The area's own pixel closest to its centroid.
    let best = -1, bestD = Infinity;
    for (let i = 0; i < alpha.length; i++) {
        if (!alpha[i]) continue;
        const dx = (i % width) - cx, dy = ((i / width) | 0) - cy;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
    }
    const col = COLS[Math.min(2, Math.floor((cx / width) * 3))];
    const row = ROWS[Math.min(2, Math.floor((cy / height) * 3))];
    const fraction = count / (width * height);
    const pct = fraction >= 0.1 ? `${Math.round(fraction * 100)}%` : `${(fraction * 100).toFixed(1).replace(".", ",")}%`;
    let tone = "";
    if (basePixels) {
        const m = lum / count;
        tone = m < 85 ? ", tom escuro" : m > 170 ? ", tom claro" : ", tom médio";
    }
    return {
        n,
        anchor: { x: best % width, y: (best / width) | 0 },
        fraction,
        description: `${row} ${col}, ${pct} da tela${tone}`,
    };
}

// Union of the areas an action names (empty list = all of them).
export function unionOf(areas: { n: number; alpha: Uint8ClampedArray }[], which: number[]): Uint8ClampedArray | null {
    const chosen = which.length ? areas.filter(a => which.includes(a.n)) : areas;
    if (!chosen.length) return null;
    const out = new Uint8ClampedArray(chosen[0].alpha.length);
    for (const a of chosen) for (let i = 0; i < out.length; i++) if (a.alpha[i]) out[i] = 255;
    return out;
}
