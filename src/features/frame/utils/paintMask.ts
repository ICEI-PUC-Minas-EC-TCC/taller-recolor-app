// src/features/frame/utils/paintMask.ts
// Shared circle/stroke stamping used by every tool that paints into a
// Uint8ClampedArray mask: the segmentation marker mask (useBrush.ts, values
// 1=FG/2=BG) and the per-Layer maskAlpha (App.tsx handlePaintActiveLayer,
// values 0..255). Pulled out so the two don't duplicate the same bounded
// nested-loop scan.

// Mutates in place — private on purpose. The exported wrappers below copy
// once and then stamp, which matters for paintStroke: copying the whole
// mask per stamp would be O(pixels x stamps) (a 1399x2000 image is 2.8M
// entries — a stroke would copy that dozens of times per pointer event).
function stampCircle(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    x: number,
    y: number,
    radius: number,
    value: number
): void {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.round(x - radius));
    const y0 = Math.max(0, Math.round(y - radius));
    const x1 = Math.min(width - 1, Math.round(x + radius));
    const y1 = Math.min(height - 1, Math.round(y + radius));
    for (let yy = y0; yy <= y1; yy++) {
        const dy = yy - y;
        for (let xx = x0; xx <= x1; xx++) {
            const dx = xx - x;
            if (dx * dx + dy * dy <= r2) {
                mask[yy * width + xx] = value;
            }
        }
    }
}

export function paintCircle(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    x: number,
    y: number,
    radius: number,
    value: number
): Uint8ClampedArray {
    if (width <= 0 || height <= 0) return mask;
    const next = mask.slice(); // copy-on-write, so React (and callers) see a new reference
    stampCircle(next, width, height, x, y, radius, value);
    return next;
}

// Stamps circles along the segment (x0,y0)->(x1,y1) so a fast drag paints a
// continuous stroke instead of a dotted trail. Pointer events only fire so
// often (and coalesce under load), so moving the mouse quickly leaves large
// gaps between consecutive positions — stamping only at each reported point
// is what produced "many dots" instead of a line. Spacing is half the
// radius, which keeps consecutive stamps overlapping for any radius.
export function paintStroke(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    value: number
): Uint8ClampedArray {
    if (width <= 0 || height <= 0) return mask;
    const next = mask.slice();
    const dx = x1 - x0;
    const dy = y1 - y0;
    const distance = Math.hypot(dx, dy);
    const step = Math.max(1, radius / 2);
    const steps = Math.max(1, Math.ceil(distance / step));
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        stampCircle(next, width, height, x0 + dx * t, y0 + dy * t, radius, value);
    }
    return next;
}
