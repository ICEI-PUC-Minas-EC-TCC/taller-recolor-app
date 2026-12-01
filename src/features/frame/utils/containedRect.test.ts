import { describe, it, expect } from "vitest";
import { getContainedRect, getContainScale, getScaledRect } from "./containedRect";

describe("getContainedRect", () => {
    it("letterboxes left/right when the image is taller (relatively) than the container", () => {
        // 800x600 image inside a 1000x500 container: height is the limiting
        // dimension (scale = 500/600), width shrinks and gets centered.
        const rect = getContainedRect(1000, 500, 800, 600);
        expect(rect.width).toBeCloseTo(666.67, 1);
        expect(rect.height).toBe(500);
        expect(rect.x).toBeCloseTo(166.67, 1);
        expect(rect.y).toBe(0);
    });

    it("letterboxes top/bottom when the image is wider (relatively) than the container", () => {
        // 800x600 image inside a 500x1000 container: width is the limiting
        // dimension (scale = 500/800), height shrinks and gets centered.
        const rect = getContainedRect(500, 1000, 800, 600);
        expect(rect.width).toBe(500);
        expect(rect.height).toBeCloseTo(375, 1);
        expect(rect.x).toBe(0);
        expect(rect.y).toBeCloseTo(312.5, 1);
    });

    it("fills the container exactly when aspect ratios match", () => {
        const rect = getContainedRect(400, 300, 800, 600);
        expect(rect).toEqual({ x: 0, y: 0, width: 400, height: 300 });
    });

    it("scales a smaller-than-container image up to fit (object-fit: contain always scales, never crops)", () => {
        const rect = getContainedRect(1000, 1000, 100, 50);
        expect(rect.width).toBe(1000);
        expect(rect.height).toBe(500);
        expect(rect.x).toBe(0);
        expect(rect.y).toBe(250);
    });

    it("returns a zero rect for degenerate (zero/negative) inputs instead of NaN/Infinity", () => {
        expect(getContainedRect(0, 500, 800, 600)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
        expect(getContainedRect(500, 500, 0, 600)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
        expect(getContainedRect(-1, 500, 800, 600)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    });
});

describe("getContainScale", () => {
    it("returns the limiting scale factor (matches getContainedRect's own math)", () => {
        expect(getContainScale(1000, 500, 800, 600)).toBeCloseTo(500 / 600, 5);
        expect(getContainScale(500, 1000, 800, 600)).toBeCloseTo(500 / 800, 5);
    });

    it("returns 0 for degenerate inputs", () => {
        expect(getContainScale(0, 500, 800, 600)).toBe(0);
        expect(getContainScale(500, 500, 0, 600)).toBe(0);
    });
});

describe("getScaledRect", () => {
    it("scales the image by the given factor, centered in the container, ignoring container aspect ratio", () => {
        // 100x50 natural image at 200% zoom = 200x100, centered in a 1000x1000 box.
        const rect = getScaledRect(1000, 1000, 100, 50, 2);
        expect(rect).toEqual({ x: 400, y: 450, width: 200, height: 100 });
    });

    it("at scale=1 renders the image at its natural pixel size (the '100%' zoom level)", () => {
        const rect = getScaledRect(1000, 800, 300, 200, 1);
        expect(rect.width).toBe(300);
        expect(rect.height).toBe(200);
    });

    it("returns a zero rect for a zero/negative scale instead of collapsing to NaN", () => {
        expect(getScaledRect(1000, 1000, 100, 50, 0)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
        expect(getScaledRect(1000, 1000, 100, 50, -1)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    });
});
