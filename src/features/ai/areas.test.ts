// src/features/ai/areas.test.ts
import { describe, it, expect } from "vitest";
import { summarizeArea, unionOf } from "./areas";

function block(w: number, h: number, x0: number, y0: number, x1: number, y1: number) {
    const a = new Uint8ClampedArray(w * h);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * w + x] = 255;
    return a;
}

describe("summarizeArea", () => {
    it("says where, how big and how dark, in the words the model reads", () => {
        const w = 30, h = 30;
        const px = new Uint8ClampedArray(w * h * 4).fill(40); // dark everywhere
        const s = summarizeArea(1, block(w, h, 0, 0, 10, 10), w, h, px)!;
        expect(s.description).toBe("no alto à esquerda, 11% da tela, tom escuro");
        expect(s.anchor.x).toBeLessThan(10);
        expect(s.anchor.y).toBeLessThan(10);
    });

    it("anchors the number inside a curved area, not on its empty centroid", () => {
        const w = 20, h = 20;
        // an L shape: its centroid falls in the empty corner
        const a = new Uint8ClampedArray(w * h);
        for (let y = 0; y < 20; y++) a[y * w] = 255;
        for (let x = 0; x < 20; x++) a[19 * w + x] = 255;
        const s = summarizeArea(2, a, w, h, null)!;
        expect(a[s.anchor.y * w + s.anchor.x]).toBe(255);
    });

    it("empty area -> nothing", () => {
        expect(summarizeArea(1, new Uint8ClampedArray(4), 2, 2, null)).toBeNull();
    });
});

describe("unionOf", () => {
    const w = 4, h = 1;
    const areas = [
        { n: 1, alpha: new Uint8ClampedArray([255, 0, 0, 0]) },
        { n: 2, alpha: new Uint8ClampedArray([0, 255, 0, 0]) },
        { n: 3, alpha: new Uint8ClampedArray([0, 0, 255, 0]) },
    ];
    it("the areas an action names", () => {
        expect(Array.from(unionOf(areas, [1, 3])!)).toEqual([255, 0, 255, 0]);
    });
    it("an empty list means all of them", () => {
        expect(Array.from(unionOf(areas, [])!)).toEqual([255, 255, 255, 0]);
        expect(w * h).toBe(4);
    });
    it("numbers that are not selected give nothing", () => {
        expect(unionOf(areas, [7])).toBeNull();
    });
});
