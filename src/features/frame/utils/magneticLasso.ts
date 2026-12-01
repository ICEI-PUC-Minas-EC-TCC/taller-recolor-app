// src/features/frame/utils/magneticLasso.ts
// Pure algorithm behind the Magnetic Lasso tool — no DOM/canvas here (same
// pattern as utils/containedRect.ts and utils/recolor.ts), so it's
// unit-testable and the React layer (MagneticLassoOverlay.tsx) only has to
// wire pointer events to it.
//
// This is the same idea Photoshop's Magnetic Lasso is built on — live-wire /
// "Intelligent Scissors" (Mortensen & Barrett, 1995): treat the image as a
// graph where every pixel is a node, the cost of moving onto a pixel is LOW
// where the image has a strong edge and HIGH where it's flat, and the
// "magnetic" line from the last anchor to the cursor is the CHEAPEST path
// through that graph, recomputed live as the cursor moves. A pixel a user
// drags near doesn't just get grabbed — the path is pulled toward whatever
// real edge is nearby, which is why it can cut cleanly around a corner
// instead of cutting the corner off.
//
// Torres-García's paintings are an unusually good fit for this: every
// compartment is bounded by a thick, high-contrast black outline, so the
// cost field has a small number of very cheap "channels" (the outlines) that
// the path falls into almost regardless of exactly where the cursor is.

export interface CostField {
    width: number;
    height: number;
    // 0-255 per pixel, 0 = cheapest to cross (a strong edge), 255 = most
    // expensive (flat interior). Quantized (not float) so the pathfinder
    // below can use a bucket queue (Dial's algorithm) instead of a binary
    // heap — with only 256 distinct costs, that's O(V) instead of
    // O(V log V), which is what keeps this fast enough to rerun on every
    // pointermove.
    cost: Uint8ClampedArray;
}

// Sobel gradient magnitude, normalized to 0-255 by the image's OWN observed
// range (not a fixed divisor) — a lightly scanned painting and a high-
// contrast one should both end up using the full 0-255 cost range, since
// what matters is which edges are strongest WITHIN this image, not their
// absolute pixel values.
function sobelMagnitude(gray: Float32Array, width: number, height: number): Float32Array {
    const mag = new Float32Array(width * height);
    const at = (x: number, y: number) => gray[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const gx =
                -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) +
                at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
            const gy =
                -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) +
                at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
            mag[y * width + x] = Math.sqrt(gx * gx + gy * gy);
        }
    }
    return mag;
}

// Extracted from computeCostField so the Contrast slider can re-quantize the
// same underlying gradient magnitude live, without redoing the O(pixels)
// Sobel pass on every slider tick — see remapCostField below.
export interface GradientField {
    width: number;
    height: number;
    magnitude: Float32Array; // raw Sobel magnitude, unnormalized
    maxMagnitude: number;
}

export function computeGradientField(rgba: Uint8ClampedArray, width: number, height: number): GradientField {
    const gray = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        // Rec. 601 luma — consistent with the rest of the app's grayscale handling.
        gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }
    const magnitude = sobelMagnitude(gray, width, height);
    let maxMagnitude = 0;
    for (let i = 0; i < magnitude.length; i++) if (magnitude[i] > maxMagnitude) maxMagnitude = magnitude[i];
    return { width, height, magnitude, maxMagnitude: Math.max(maxMagnitude, 1e-6) };
}

// Contrast in [0,1]: how forgiving the path is about weak edges. Low
// contrast follows almost any local gradient (useful on a faint or worn
// line); high contrast only trusts the strongest edges in the image and
// otherwise treats everything as equally expensive, which keeps the path
// from being tempted off a strong outline by a patch of canvas texture.
// Implemented as a gamma on the normalized gradient — gamma > 1 (high
// contrast) pushes mid-strength gradients toward the expensive end instead
// of a middling cost.
export function remapCostField(field: GradientField, contrast: number): CostField {
    const gamma = 0.4 + clamp01(contrast) * 3.6; // ~0.4 (forgiving) .. 4.0 (strict)
    const { width, height, magnitude, maxMagnitude } = field;
    const cost = new Uint8ClampedArray(width * height);
    for (let i = 0; i < magnitude.length; i++) {
        const norm = magnitude[i] / maxMagnitude; // 0..1, 1 = strongest edge anywhere in the image
        const inv = 1 - Math.pow(norm, gamma); // 0 at the strongest edges, ->1 in flat areas
        cost[i] = Math.round(clamp01(inv) * 255);
    }
    return { width, height, cost };
}

function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

export interface Point {
    x: number;
    y: number;
}

// Bounded live-wire: cheapest path from `from` to `to`, searched only inside
// a padded window around the two points (not the whole image) — a stroke is
// always local, and this is what keeps a per-pointermove recomputation cheap
// even on a multi-thousand-pixel-wide painting. `margin` is how far outside
// the straight-line bounding box the search is allowed to wander (the "how
// far can the path bulge to reach a real edge" budget) — the actual
// Photoshop-style "Width" parameter, so a wobbly hand-drawn outline that
// isn't perfectly between anchor and cursor can still be found.
//
// Dial's algorithm (a bucket-queue Dijkstra), not a binary heap: edge costs
// here are integers in [0,255] (CostField is quantized for exactly this), so
// a plain array of 256 buckets holding "pixels at this exact distance so
// far" gives O(pixels-in-window) instead of O(n log n) — the difference
// between "recomputable every frame" and "not."
// Hard cap on the search window's side length, independent of how far apart
// `from`/`to` are — without this, a fast cursor whip across the canvas would
// blow the window (and the bucket-queue work below) up to the size of the
// whole image on a single pointermove. The window stays anchored around
// `from` (where the wire actually starts) and `to` gets clamped into it, so
// a too-far cursor just means the preview reaches partway toward it instead
// of the exact pointer position — correct behavior, since there's no live
// wire to draw all the way to a point 1000px away anyway.
const MAX_WINDOW_SIDE = 400;

export function findLiveWirePath(field: CostField, from: Point, to: Point, margin: number): Point[] {
    const { width, height, cost } = field;
    let minX = Math.max(0, Math.min(from.x, to.x) - margin);
    let maxX = Math.min(width - 1, Math.max(from.x, to.x) + margin);
    let minY = Math.max(0, Math.min(from.y, to.y) - margin);
    let maxY = Math.min(height - 1, Math.max(from.y, to.y) + margin);
    if (maxX - minX + 1 > MAX_WINDOW_SIDE) {
        if (to.x >= from.x) maxX = Math.min(maxX, minX + MAX_WINDOW_SIDE - 1);
        else minX = Math.max(minX, maxX - MAX_WINDOW_SIDE + 1);
    }
    if (maxY - minY + 1 > MAX_WINDOW_SIDE) {
        if (to.y >= from.y) maxY = Math.min(maxY, minY + MAX_WINDOW_SIDE - 1);
        else minY = Math.max(minY, maxY - MAX_WINDOW_SIDE + 1);
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w <= 0 || h <= 0) return [from, to];
    // `to` itself may sit outside the (possibly shrunk) window — clamp it so
    // every array index built from it below stays in bounds. The returned
    // path's last point is this clamped target, not necessarily the exact
    // cursor position; the caller renders whatever the path actually ends at.
    to = { x: Math.min(maxX, Math.max(minX, to.x)), y: Math.min(maxY, Math.max(minY, to.y)) };

    const local = (x: number, y: number) => (y - minY) * w + (x - minX);
    const n = w * h;
    const dist = new Int32Array(n).fill(-1);
    const prev = new Int32Array(n).fill(-1);

    // MAX_EDGE_COST bounds how much a single step can cost — cost is 0..255
    // per node, an edge's cost is the average of its two endpoints, so at
    // most 255 per step. Bucket count needs to cover the worst-case total
    // path distance: (w+h) steps * 255 is the true worst case, but that
    // makes for a huge, mostly-empty bucket array on a big window. In
    // practice a live-wire path never needs to cross the WHOLE window at
    // near-max cost (if it did, there's no real edge here at all and the
    // straight-line fallback below is more honest anyway), so the bucket
    // count is capped and any node not reached within it is simply left
    // unreached — same effect as "no good path found," which is when the
    // fallback should trigger regardless of exactly how far the search got.
    const MAX_BUCKETS = 20000;
    const buckets: number[][] = Array.from({ length: MAX_BUCKETS }, () => []);

    const fromLocal = local(from.x, from.y);
    dist[fromLocal] = 0;
    buckets[0].push(fromLocal);

    const toLocal = local(to.x, to.y);
    const neighborOffsets = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];

    let reached = dist[toLocal] >= 0;
    for (let bucket = 0; bucket < MAX_BUCKETS && !reached; bucket++) {
        const items = buckets[bucket];
        for (let idx = 0; idx < items.length; idx++) {
            const nodeLocal = items[idx];
            if (dist[nodeLocal] !== bucket) continue; // stale entry (node already finalized at a lower bucket)
            if (nodeLocal === toLocal) { reached = true; break; }
            const nx0 = minX + (nodeLocal % w);
            const ny0 = minY + Math.floor(nodeLocal / w);
            const nodeCost = cost[ny0 * width + nx0];
            for (const [dx, dy] of neighborOffsets) {
                const nx = nx0 + dx, ny = ny0 + dy;
                if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
                const neighborLocal = local(nx, ny);
                const neighborCost = cost[ny * width + nx];
                // Diagonal steps cost proportionally more (root-2 distance),
                // same convention grid-based pathfinders use so a diagonal
                // shortcut isn't unfairly cheaper than two orthogonal steps.
                const step = Math.round(((nodeCost + neighborCost) / 2) * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1));
                const newDist = bucket + Math.max(1, step);
                if (newDist < MAX_BUCKETS && (dist[neighborLocal] < 0 || newDist < dist[neighborLocal])) {
                    dist[neighborLocal] = newDist;
                    prev[neighborLocal] = nodeLocal;
                    buckets[newDist].push(neighborLocal);
                }
            }
        }
        if (reached) break;
    }

    if (dist[toLocal] < 0) {
        // No path found inside the window (the cursor is somewhere with no
        // real nearby edge at all) — a straight line is a more honest
        // preview than a stale/wrong path, and it's exactly what an anchor
        // click there would freeze anyway.
        return [from, to];
    }

    const path: Point[] = [];
    let cur = toLocal;
    while (cur !== -1) {
        const x = minX + (cur % w);
        const y = minY + Math.floor(cur / w);
        path.push({ x, y });
        if (cur === fromLocal) break;
        cur = prev[cur];
    }
    path.reverse();
    return path;
}

// Rasterizes a CLOSED polygon (the frozen anchor path, looped back to its
// start) into a natural-resolution alpha mask — even-odd scanline fill, the
// standard approach for a polygon that may be non-convex (a traced painting
// outline usually is). One row of intersections at a time, matching how the
// rest of the codebase avoids allocating a full width*height temporary
// where a streaming pass will do.
export function rasterizePolygon(points: Point[], width: number, height: number): Uint8ClampedArray {
    const mask = new Uint8ClampedArray(width * height);
    if (points.length < 3) return mask;

    for (let y = 0; y < height; y++) {
        const yc = y + 0.5; // sample at pixel centers, standard scanline convention
        const xs: number[] = [];
        for (let i = 0; i < points.length; i++) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            if (a.y === b.y) continue;
            const yMin = Math.min(a.y, b.y), yMax = Math.max(a.y, b.y);
            if (yc < yMin || yc >= yMax) continue;
            const t = (yc - a.y) / (b.y - a.y);
            xs.push(a.x + t * (b.x - a.x));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
            // Pixel-center convention, consistent with the yc test above: a
            // column x is "inside" iff its center (x+0.5) falls in
            // [xs[i], xs[i+1]) — not "round the edge coordinates," which
            // would inconsistently include or exclude a boundary column
            // depending on which side of .5 it happened to round to.
            const xStart = Math.max(0, Math.ceil(xs[i] - 0.5));
            const xEnd = Math.min(width - 1, Math.ceil(xs[i + 1] - 0.5) - 1);
            for (let x = xStart; x <= xEnd; x++) mask[y * width + x] = 255;
        }
    }
    return mask;
}
