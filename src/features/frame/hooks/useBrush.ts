// src/features/frame/hooks/useBrush.ts
// Holds a Uint8ClampedArray mask (W×H). paint(x,y,val,r,prev) draws a solid
// circle with value 1 (FG) or 2 (BG) — or, when `prev` is given (a drag
// continuing from the last reported pointer position), a continuous stroke
// from there to (x,y), so fast drags don't leave a dotted trail. Calls
// onChange(mask) whenever modified. Re-created if (width,height) change.

import { useEffect, useState } from "react";
import { paintCircle, paintStroke } from "../utils/paintMask";

export function useBrush(
    width: number,
    height: number,
    onChange?: (mask: Uint8ClampedArray) => void
) {
    const [mask, setMask] = useState<Uint8ClampedArray>(() => new Uint8ClampedArray(Math.max(1, width * height)));

    // Recreate mask if size changes
    useEffect(() => {
        if (width <= 0 || height <= 0) return;
        setMask(new Uint8ClampedArray(width * height));
    }, [width, height]);

    const W = width;
    const H = height;

    function paint(x: number, y: number, value: 1 | 2, radius = 8, prev?: { x: number; y: number }) {
        if (W <= 0 || H <= 0) return;
        const next = prev
            ? paintStroke(mask, W, H, prev.x, prev.y, x, y, radius, value)
            : paintCircle(mask, W, H, x, y, radius, value);
        setMask(next);
        onChange?.(next);
    }

    function clear() {
        if (W <= 0 || H <= 0) return;
        const next = new Uint8ClampedArray(W * H);
        setMask(next);
        onChange?.(next);
    }

    return { mask, paint, clear };
}
