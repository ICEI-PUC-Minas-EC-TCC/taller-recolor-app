import { describe, it, expect } from "vitest";
import { srgbToLab, deltaE2000, deltaE2000Rgb, meanDeltaE } from "./deltaE";

describe("srgbToLab", () => {
    it("maps white to L*≈100, a*≈0, b*≈0", () => {
        const { l, a, b } = srgbToLab(255, 255, 255);
        expect(l).toBeCloseTo(100, 1);
        expect(a).toBeCloseTo(0, 1);
        expect(b).toBeCloseTo(0, 1);
    });

    it("maps black to L*=0, a*=0, b*=0", () => {
        const { l, a, b } = srgbToLab(0, 0, 0);
        expect(l).toBeCloseTo(0, 5);
        expect(a).toBeCloseTo(0, 5);
        expect(b).toBeCloseTo(0, 5);
    });
});

describe("deltaE2000", () => {
    it("is zero for identical colors", () => {
        const lab = srgbToLab(120, 60, 30);
        expect(deltaE2000(lab, lab)).toBeCloseTo(0, 6);
    });

    it("is symmetric", () => {
        const a = srgbToLab(200, 40, 40);
        const b = srgbToLab(40, 120, 200);
        expect(deltaE2000(a, b)).toBeCloseTo(deltaE2000(b, a), 6);
    });

    it("equals exactly 100 between neutral black and neutral white (pure lightness difference)", () => {
        // C1=C2=0 zeroes out every chroma/hue term, and Lbar'=50 makes
        // SL=1, so this reduces to |dL'| — a value derivable by hand from
        // the formula, not a recalled literature constant.
        expect(deltaE2000({ l: 100, a: 0, b: 0 }, { l: 0, a: 0, b: 0 })).toBeCloseTo(100, 6);
    });

    it("increases with larger perceptual separation (monotonic sanity check)", () => {
        const base = srgbToLab(128, 128, 128);
        const near = srgbToLab(130, 128, 128);
        const far = srgbToLab(200, 128, 128);
        expect(deltaE2000(base, near)).toBeLessThan(deltaE2000(base, far));
    });
});

describe("deltaE2000Rgb", () => {
    it("is zero for the same RGB triple", () => {
        expect(deltaE2000Rgb(10, 20, 30, 10, 20, 30)).toBeCloseTo(0, 6);
    });
});

describe("meanDeltaE", () => {
    // 2 pixels, RGBA
    const a = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
    const b = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255]);

    it("returns null when the mask selects nothing", () => {
        const mask = new Uint8ClampedArray([0, 0]);
        expect(meanDeltaE(a, b, mask)).toBeNull();
    });

    it("averages only masked pixels", () => {
        const mask = new Uint8ClampedArray([1, 0]);
        // Pixel 0 is identical in both buffers → mean ΔE is 0.
        expect(meanDeltaE(a, b, mask)).toBeCloseTo(0, 6);
    });

    it("picks up a real difference when the differing pixel is masked in", () => {
        const mask = new Uint8ClampedArray([0, 1]);
        expect(meanDeltaE(a, b, mask)!).toBeGreaterThan(0);
    });
});
