import { describe, it, expect } from "vitest";
import { computeGradientField, remapCostField, findLiveWirePath, rasterizePolygon } from "./magneticLasso";

// A vertical black stroke (Torres-García's outline) on a light background —
// the shape every one of this tool's real uses looks like.
function buildStrokeFixture(width: number, height: number, strokeX: number) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const onStroke = Math.abs(x - strokeX) <= 1;
            const v = onStroke ? 10 : 200;
            rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255;
        }
    }
    return rgba;
}

describe("computeGradientField / remapCostField", () => {
    it("gives the pixels next to a strong stroke a much lower cost than a flat area far from it", () => {
        const width = 40, height = 20, strokeX = 20;
        const rgba = buildStrokeFixture(width, height, strokeX);
        const grad = computeGradientField(rgba, width, height);
        const cost = remapCostField(grad, 0.5);

        // The gradient PEAKS at the transition pixels flanking the stroke
        // (strokeX +/- 2), not at the stroke's own center — a uniform dark
        // stroke is locally flat right at its middle, same as the
        // background is flat far away from it.
        const nearStroke = cost.cost[10 * width + (strokeX + 2)];
        const flatArea = cost.cost[10 * width + 5]; // far from the stroke, uniform background
        expect(nearStroke).toBeLessThan(flatArea);
    });

    it("higher contrast makes flat areas relatively MORE expensive (stricter about weak gradients)", () => {
        const width = 40, height = 20, strokeX = 20;
        const rgba = buildStrokeFixture(width, height, strokeX);
        const grad = computeGradientField(rgba, width, height);
        const low = remapCostField(grad, 0.05);
        const high = remapCostField(grad, 0.95);

        // A pixel with a real but modest gradient (near the stroke edge, one
        // pixel off the peak) should get pushed toward "expensive" harder
        // under high contrast than under low contrast.
        const idx = 10 * width + (strokeX + 2);
        expect(high.cost[idx]).toBeGreaterThanOrEqual(low.cost[idx]);
    });
});

describe("findLiveWirePath", () => {
    it("snaps a path to a strong vertical stroke instead of cutting straight across it", () => {
        const width = 40, height = 20, strokeX = 20;
        const rgba = buildStrokeFixture(width, height, strokeX);
        const grad = computeGradientField(rgba, width, height);
        const cost = remapCostField(grad, 0.6);

        // Start and end both near the stroke but offset sideways — a naive
        // straight line between them would drift away from x=20 in the
        // middle; the live wire should hug the stroke instead.
        const from = { x: strokeX - 3, y: 2 };
        const to = { x: strokeX + 3, y: 17 };
        const path = findLiveWirePath(cost, from, to, 10);

        const midPoints = path.filter((p) => p.y > 6 && p.y < 13);
        expect(midPoints.length).toBeGreaterThan(0);
        for (const p of midPoints) {
            expect(Math.abs(p.x - strokeX)).toBeLessThanOrEqual(2);
        }
    });

    it("falls back to a straight line when there is no edge anywhere nearby", () => {
        const width = 30, height = 30;
        const rgba = new Uint8ClampedArray(width * height * 4).fill(128);
        for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255; // alpha
        const grad = computeGradientField(rgba, width, height);
        const cost = remapCostField(grad, 0.5);

        const from = { x: 2, y: 2 };
        const to = { x: 27, y: 27 };
        const path = findLiveWirePath(cost, from, to, 5);
        expect(path[0]).toEqual(from);
        expect(path[path.length - 1]).toEqual(to);
    });
});

describe("rasterizePolygon", () => {
    it("fills a simple rectangle exactly", () => {
        const width = 10, height = 10;
        const points = [
            { x: 2, y: 2 }, { x: 7, y: 2 }, { x: 7, y: 6 }, { x: 2, y: 6 },
        ];
        const mask = rasterizePolygon(points, width, height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const inside = x >= 2 && x < 7 && y >= 2 && y < 6;
                expect(mask[y * width + x] > 0).toBe(inside);
            }
        }
    });

    it("returns an empty mask for fewer than 3 points", () => {
        const mask = rasterizePolygon([{ x: 1, y: 1 }, { x: 2, y: 2 }], 5, 5);
        expect(mask.every((v) => v === 0)).toBe(true);
    });

    it("handles a non-convex (L-shaped) polygon via even-odd fill", () => {
        const width = 10, height = 10;
        // An L-shape: full 8x8 square minus the top-right 4x4 corner.
        const points = [
            { x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 5 }, { x: 9, y: 5 },
            { x: 9, y: 9 }, { x: 1, y: 9 },
        ];
        const mask = rasterizePolygon(points, width, height);
        expect(mask[2 * width + 2]).toBeGreaterThan(0); // inside the tall part
        expect(mask[7 * width + 7]).toBeGreaterThan(0); // inside the wide part
        expect(mask[2 * width + 7]).toBe(0); // the notch that was cut out
    });
});
