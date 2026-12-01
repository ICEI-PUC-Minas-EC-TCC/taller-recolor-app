import { describe, it, expect } from "vitest";
import { paintCircle, paintStroke } from "./paintMask";

const W = 40;
const H = 40;

function emptyMask() {
    return new Uint8ClampedArray(W * H);
}

function at(mask: Uint8ClampedArray, x: number, y: number) {
    return mask[y * W + x];
}

describe("paintCircle", () => {
    it("stamps a filled circle of the given value", () => {
        const out = paintCircle(emptyMask(), W, H, 20, 20, 3, 1);
        expect(at(out, 20, 20)).toBe(1);
        expect(at(out, 22, 20)).toBe(1);
        expect(at(out, 30, 20)).toBe(0);
    });

    it("does not mutate the input (copy-on-write)", () => {
        const input = emptyMask();
        const out = paintCircle(input, W, H, 20, 20, 3, 1);
        expect(at(input, 20, 20)).toBe(0);
        expect(at(out, 20, 20)).toBe(1);
    });

    it("clamps at the edges without wrapping to the other side", () => {
        const out = paintCircle(emptyMask(), W, H, 0, 20, 4, 1);
        expect(at(out, 0, 20)).toBe(1);
        expect(at(out, W - 1, 20)).toBe(0); // would be set if x wrapped
    });
});

describe("paintStroke", () => {
    it("fills a continuous line between two far-apart points", () => {
        // The dotted-trail bug: a fast drag reports only the endpoints, so
        // stamping just those left gaps in between.
        const out = paintStroke(emptyMask(), W, H, 5, 20, 35, 20, 2, 1);
        for (let x = 5; x <= 35; x++) {
            expect(at(out, x, 20)).toBe(1);
        }
    });

    it("leaves no gap along a diagonal drag", () => {
        const out = paintStroke(emptyMask(), W, H, 5, 5, 30, 30, 2, 1);
        for (let i = 5; i <= 30; i++) {
            expect(at(out, i, i)).toBe(1);
        }
    });

    it("matches paintCircle when start and end are the same point", () => {
        const stroke = paintStroke(emptyMask(), W, H, 20, 20, 20, 20, 3, 1);
        const circle = paintCircle(emptyMask(), W, H, 20, 20, 3, 1);
        expect(Array.from(stroke)).toEqual(Array.from(circle));
    });

    it("does not paint outside the stroke's radius", () => {
        const out = paintStroke(emptyMask(), W, H, 10, 20, 20, 20, 2, 1);
        expect(at(out, 15, 20)).toBe(1); // on the line
        expect(at(out, 15, 25)).toBe(0); // well clear of it
        expect(at(out, 30, 20)).toBe(0); // past the end
    });

    it("does not mutate the input", () => {
        const input = emptyMask();
        paintStroke(input, W, H, 5, 5, 30, 30, 2, 1);
        expect(Array.from(input).every((v) => v === 0)).toBe(true);
    });

    it("writes the given value (e.g. 2 = background marker, 0 = erase)", () => {
        const fg = paintStroke(emptyMask(), W, H, 5, 5, 15, 5, 2, 2);
        expect(at(fg, 10, 5)).toBe(2);
        const erased = paintStroke(fg, W, H, 5, 5, 15, 5, 2, 0);
        expect(at(erased, 10, 5)).toBe(0);
    });
});
