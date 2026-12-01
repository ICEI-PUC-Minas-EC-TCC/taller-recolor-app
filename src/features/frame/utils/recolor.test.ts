import { describe, it, expect } from "vitest";
import {
    rgbToHsl,
    hslToRgb,
    hexToRgb,
    kMeansColors,
    recolorPixel,
    recolorRegion,
    type RGB,
    type RampColors,
} from "./recolor";
import { srgbToLab } from "./deltaE";

describe("rgbToHsl / hslToRgb", () => {
    it("round-trips pure red, green, blue, gray and white", () => {
        const samples: RGB[] = [
            { r: 255, g: 0, b: 0 },
            { r: 0, g: 255, b: 0 },
            { r: 0, g: 0, b: 255 },
            { r: 128, g: 128, b: 128 },
            { r: 255, g: 255, b: 255 },
        ];
        for (const rgb of samples) {
            const back = hslToRgb(rgbToHsl(rgb));
            expect(back.r).toBeCloseTo(rgb.r, -1);
            expect(back.g).toBeCloseTo(rgb.g, -1);
            expect(back.b).toBeCloseTo(rgb.b, -1);
        }
    });
});

describe("hexToRgb", () => {
    it("parses 6-digit and 3-digit hex", () => {
        expect(hexToRgb("#F9B907")).toEqual({ r: 249, g: 185, b: 7 });
        expect(hexToRgb("F00")).toEqual({ r: 255, g: 0, b: 0 });
    });
});

describe("kMeansColors", () => {
    it("recovers two well-separated color clusters deterministically", () => {
        const reds: RGB[] = Array.from({ length: 20 }, (_, i) => ({ r: 200 + (i % 5), g: 10, b: 10 }));
        const blues: RGB[] = Array.from({ length: 20 }, (_, i) => ({ r: 10, g: 10, b: 200 + (i % 5) }));
        const { centroids, counts } = kMeansColors([...reds, ...blues], 2);

        expect(counts.reduce((a, b) => a + b, 0)).toBe(40);
        // One centroid should land near red, the other near blue (order not guaranteed).
        const isRedish = (c: RGB) => c.r > 150 && c.b < 50;
        const isBlueish = (c: RGB) => c.b > 150 && c.r < 50;
        expect(centroids.some(isRedish)).toBe(true);
        expect(centroids.some(isBlueish)).toBe(true);
    });

    it("is deterministic — same input, same output every time", () => {
        const pixels: RGB[] = Array.from({ length: 30 }, (_, i) => ({ r: (i * 7) % 255, g: (i * 13) % 255, b: (i * 5) % 255 }));
        const a = kMeansColors(pixels, 3);
        const b = kMeansColors(pixels, 3);
        expect(a.centroids).toEqual(b.centroids);
    });
});

describe("recolorPixel", () => {
    it("shifts hue by the given delta while preserving lightness", () => {
        const pixel: RGB = { r: 200, g: 40, b: 40 }; // reddish
        const beforeL = rgbToHsl(pixel).l;
        const result = recolorPixel(pixel, 240, 0.8, 100); // big hue shift, full intensity
        const after = rgbToHsl(result);
        expect(after.l).toBeCloseTo(beforeL, 1);
        // Hue should have moved meaningfully away from the original.
        const before = rgbToHsl(pixel);
        const diff = Math.min(Math.abs(after.h - before.h), 360 - Math.abs(after.h - before.h));
        expect(diff).toBeGreaterThan(60);
    });

    it("at intensity=0 returns (approximately) the original pixel", () => {
        const pixel: RGB = { r: 120, g: 60, b: 30 };
        const result = recolorPixel(pixel, 180, 0.9, 0);
        expect(result.r).toBeCloseTo(pixel.r, -1);
        expect(result.g).toBeCloseTo(pixel.g, -1);
        expect(result.b).toBeCloseTo(pixel.b, -1);
    });
});

describe("recolorRegion", () => {
    // 4x1 image: two "shadow" reddish pixels, two "highlight" lighter
    // reddish pixels — simulates an artist's uneven color, not a flat fill.
    function buildFixture() {
        const width = 4, height = 1;
        const baseRGBA = new Uint8ClampedArray([
            120, 20, 20, 255, // dark red (in region)
            220, 120, 120, 255, // light red/pink (in region)
            10, 10, 10, 255, // unrelated dark pixel (OUTSIDE region)
            250, 250, 250, 255, // unrelated white pixel (OUTSIDE region)
        ]);
        const maskAlpha = new Uint8ClampedArray([255, 255, 0, 0]);
        return { width, height, baseRGBA, maskAlpha };
    }

    it("leaves pixels outside the mask completely untouched", () => {
        const { width, height, baseRGBA, maskAlpha } = buildFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100, clusterCount: 2,
        });
        // Pixels 2 and 3 (outside mask) — bytes 8..15
        for (let i = 8; i < 16; i++) {
            expect(out[i]).toBe(baseRGBA[i]);
        }
    });

    it("recolors the region toward the target hue while keeping internal variation (not a flat fill)", () => {
        const { width, height, baseRGBA, maskAlpha } = buildFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100, clusterCount: 2,
        });

        const pixel0: RGB = { r: out[0], g: out[1], b: out[2] };
        const pixel1: RGB = { r: out[4], g: out[5], b: out[6] };

        // Both should have moved toward blue (target hue), away from red.
        expect(pixel0.b).toBeGreaterThan(baseRGBA[2]);
        expect(pixel1.b).toBeGreaterThan(baseRGBA[6]);

        // The two region pixels must NOT become identical — the original
        // dark/light (shadow/highlight) relationship must survive.
        expect(pixel0).not.toEqual(pixel1);
        const l0 = rgbToHsl(pixel0).l;
        const l1 = rgbToHsl(pixel1).l;
        expect(l1).toBeGreaterThan(l0); // pixel1 was lighter before, still lighter after
    });

    it("does not mutate the input buffer", () => {
        const { width, height, baseRGBA, maskAlpha } = buildFixture();
        const before = baseRGBA.slice();
        recolorRegion(baseRGBA, maskAlpha, { width, height, targetColorHex: "#14A684", intensity: 50 });
        expect(baseRGBA).toEqual(before);
    });

    it("returns the base image unchanged when the mask selects nothing", () => {
        const { width, height, baseRGBA } = buildFixture();
        const emptyMask = new Uint8ClampedArray(4);
        const out = recolorRegion(baseRGBA, emptyMask, { width, height, targetColorHex: "#E52B08", intensity: 100 });
        expect(out).toEqual(baseRGBA);
    });
});

describe("recolorRegion on a grisaille source", () => {
    // Near-grey pixels carrying a little chroma noise, the way a JPEG of a grey
    // painting does — the measured range on the two test paintings is a 2-6%
    // saturation of essentially random hue.
    function buildNoisyGreyFixture() {
        const width = 6, height = 1;
        const baseRGBA = new Uint8ClampedArray([
            100, 103, 98, 255,  // noise pushes hue one way
            140, 137, 142, 255, // ...and the other
            98, 100, 103, 255,
            145, 142, 138, 255,
            120, 118, 122, 255,
            118, 121, 117, 255,
        ]);
        const maskAlpha = new Uint8ClampedArray([255, 255, 255, 255, 255, 255]);
        return { width, height, baseRGBA, maskAlpha };
    }

    function huesOf(buf: Uint8ClampedArray, count: number): number[] {
        return Array.from({ length: count }, (_, i) =>
            rgbToHsl({ r: buf[i * 4], g: buf[i * 4 + 1], b: buf[i * 4 + 2] }).h);
    }

    it("gives every pixel the target hue instead of preserving per-pixel noise", () => {
        const { width, height, baseRGBA, maskAlpha } = buildNoisyGreyFixture();
        const before = huesOf(baseRGBA, 6);
        const beforeSpread = Math.max(...before) - Math.min(...before);
        expect(beforeSpread).toBeGreaterThan(60); // the source hues really are scattered

        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100,
        });
        const after = huesOf(out, 6);
        const afterSpread = Math.max(...after) - Math.min(...after);
        expect(afterSpread).toBeLessThan(2); // ...and are gone afterwards
    });

    it("still preserves the lightness ordering (the brushwork/volume)", () => {
        const { width, height, baseRGBA, maskAlpha } = buildNoisyGreyFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100,
        });
        const lightness = (buf: Uint8ClampedArray, i: number) =>
            rgbToHsl({ r: buf[i * 4], g: buf[i * 4 + 1], b: buf[i * 4 + 2] }).l;
        // pixel 0 is darker than pixel 1 before; must still be after
        expect(lightness(out, 0)).toBeLessThan(lightness(out, 1));
        expect(lightness(out, 2)).toBeLessThan(lightness(out, 3));
    });

    it("does NOT take the grisaille path when the source has real color", () => {
        // Same shape of fixture, but genuinely colored: a red pixel and a green
        // one. Their hue *relationship* must survive, so the spread stays wide.
        const width = 2, height = 1;
        const baseRGBA = new Uint8ClampedArray([200, 40, 40, 255, 40, 200, 40, 255]);
        const maskAlpha = new Uint8ClampedArray([255, 255]);
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100,
        });
        const after = huesOf(out, 2);
        expect(Math.abs(after[0] - after[1])).toBeGreaterThan(60);
    });

    it("honors an explicit achromatic override in both directions", () => {
        const { width, height, baseRGBA, maskAlpha } = buildNoisyGreyFixture();
        const forcedColor = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100, achromatic: false,
        });
        const forcedGrey = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: "#026097", intensity: 100, achromatic: true,
        });
        const spread = (buf: Uint8ClampedArray) => {
            const h = huesOf(buf, 6);
            return Math.max(...h) - Math.min(...h);
        };
        expect(spread(forcedColor)).toBeGreaterThan(spread(forcedGrey));
    });
});

describe("recolorRegion with method: valueRamp", () => {
    const RAMP: RampColors = { lowlight: "#1A2A44", main: "#3D6B8A", highlight: "#E8E0C8" };

    // The museum case that motivated this method: a "red" area painted with
    // visibly separate brown (dark) and near-white (light) strokes rather
    // than one mixed red. Hue-shift preserves each pixel's own hue; the
    // value ramp is supposed to ignore it entirely and place each pixel by
    // lightness alone.
    function buildMixedPigmentFixture() {
        const width = 4, height = 1;
        const baseRGBA = new Uint8ClampedArray([
            60, 40, 20, 255,   // dark brown stroke (in region)
            230, 225, 210, 255, // near-white highlight stroke (in region)
            10, 10, 10, 255,    // unrelated dark pixel (OUTSIDE region)
            250, 250, 250, 255, // unrelated white pixel (OUTSIDE region)
        ]);
        const maskAlpha = new Uint8ClampedArray([255, 255, 0, 0]);
        return { width, height, baseRGBA, maskAlpha };
    }

    function rgbDist(a: RGB, b: RGB): number {
        return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
    }

    it("maps the dark stroke toward lowlight and the light stroke toward highlight, regardless of original hue", () => {
        const { width, height, baseRGBA, maskAlpha } = buildMixedPigmentFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        const dark: RGB = { r: out[0], g: out[1], b: out[2] };
        const light: RGB = { r: out[4], g: out[5], b: out[6] };
        const lowlightRgb = hexToRgb(RAMP.lowlight);
        const highlightRgb = hexToRgb(RAMP.highlight);

        expect(rgbDist(dark, lowlightRgb)).toBeLessThan(rgbDist(dark, highlightRgb));
        expect(rgbDist(light, highlightRgb)).toBeLessThan(rgbDist(light, lowlightRgb));
    });

    it("leaves pixels outside the mask completely untouched", () => {
        const { width, height, baseRGBA, maskAlpha } = buildMixedPigmentFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        for (let i = 8; i < 16; i++) expect(out[i]).toBe(baseRGBA[i]);
    });

    it("does not mutate the input buffer", () => {
        const { width, height, baseRGBA, maskAlpha } = buildMixedPigmentFixture();
        const before = baseRGBA.slice();
        recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 50, method: "valueRamp", ramp: RAMP,
        });
        expect(baseRGBA).toEqual(before);
    });

    it("at intensity=0 returns (approximately) the original pixels", () => {
        const { width, height, baseRGBA, maskAlpha } = buildMixedPigmentFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 0, method: "valueRamp", ramp: RAMP,
        });
        for (let i = 0; i < 8; i++) expect(out[i]).toBeCloseTo(baseRGBA[i], -1);
    });

    it("does not blow up on a perfectly flat (zero-variance) region", () => {
        const width = 3, height = 1;
        const baseRGBA = new Uint8ClampedArray([120, 120, 120, 255, 120, 120, 120, 255, 120, 120, 120, 255]);
        const maskAlpha = new Uint8ClampedArray([255, 255, 255]);
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        for (let i = 0; i < out.length; i++) expect(Number.isFinite(out[i])).toBe(true);
    });

    // Regression for the actual bug report: a real "flat red patch with a
    // little scan/canvas grain" produced visible speckle/blotches instead of
    // smooth shading, because percentile normalization guarantees ~5% of a
    // region's pixels sit past `lo`/`hi` no matter how small the natural
    // spread is — including ones whose "extremeness" is pure noise — and
    // those get the FULLY saturated anchor color. Reproduced on a proper 2D
    // region (blur only engages once the region has real width/height, see
    // blurRadiusFor) with a large, mostly-uniform patch plus per-pixel noise
    // small enough that no human would call it "shading".
    // Proper integer hash (splitmix-ish bit mixing), not a linear congruence
    // of the raw pixel index — `(i * k) % smallN` has short spatial periods
    // that can resonate constructively or destructively with a box blur's
    // width, which made an earlier version of this fixture's noise pattern
    // an unreliable (non-monotonic vs. blur radius) benchmark.
    function hash32(x: number): number {
        x = (x ^ 61) ^ (x >>> 16);
        x = (x + (x << 3)) | 0;
        x = x ^ (x >>> 4);
        x = Math.imul(x, 0x27d4eb2d);
        x = x ^ (x >>> 15);
        return x >>> 0;
    }

    function buildLargeNoisyFixture() {
        const width = 60, height = 60;
        const n = width * height;
        const baseRGBA = new Uint8ClampedArray(n * 4);
        const maskAlpha = new Uint8ClampedArray(n);
        // Deterministic pseudo-noise (no RNG dependency in a test) — small
        // amplitude, the kind of grain a real scan/canvas has, nowhere near
        // a deliberate shadow-to-highlight brushstroke.
        for (let i = 0; i < n; i++) {
            const noise = (hash32(i) % 13) - 6; // roughly [-6, 6]
            const gray = 150 + noise;
            const p = i * 4;
            baseRGBA[p] = gray;
            baseRGBA[p + 1] = Math.round(gray * 0.2);
            baseRGBA[p + 2] = Math.round(gray * 0.2);
            baseRGBA[p + 3] = 255;
            maskAlpha[i] = 255;
        }
        return { width, height, baseRGBA, maskAlpha };
    }

    function meanNeighborRgbDist(buf: Uint8ClampedArray, width: number, height: number): number {
        let sum = 0, count = 0;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width - 1; x++) {
                const i0 = (y * width + x) * 4, i1 = (y * width + x + 1) * 4;
                sum += Math.sqrt((buf[i0] - buf[i1]) ** 2 + (buf[i0+1] - buf[i1+1]) ** 2 + (buf[i0+2] - buf[i1+2]) ** 2);
                count++;
            }
        }
        return sum / count;
    }

    it("does not amplify small natural noise into speckle (blur-smoothed anchor lookup)", () => {
        const { width, height, baseRGBA, maskAlpha } = buildLargeNoisyFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        const inputNoise = meanNeighborRgbDist(baseRGBA, width, height);
        const outputNoise = meanNeighborRgbDist(out, width, height);
        // Before the blur fix this ratio measured close to 10x on an
        // equivalent fixture; a smooth-shading result should stay close to
        // the source's own grain, not run away from it.
        expect(outputNoise / inputNoise).toBeLessThan(2.5);
    });

    it("still tells apart two real, spatially separate strokes despite the noise-smoothing blur", () => {
        // Same shape as buildMixedPigmentFixture's premise (a dark stroke and
        // a light stroke sharing one mask) but big enough for blurRadiusFor
        // to engage a non-zero radius, so this proves the blur doesn't wash
        // out genuine brushwork just because it also tames noise.
        const width = 40, height = 20;
        const n = width * height;
        const baseRGBA = new Uint8ClampedArray(n * 4);
        const maskAlpha = new Uint8ClampedArray(n);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                const p = i * 4;
                const dark = x < width / 2;
                const v = dark ? 50 : 220;
                baseRGBA[p] = v; baseRGBA[p + 1] = dark ? 35 : 215; baseRGBA[p + 2] = dark ? 20 : 200; baseRGBA[p + 3] = 255;
                maskAlpha[i] = 255;
            }
        }
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        const lowlightRgb = hexToRgb(RAMP.lowlight);
        const highlightRgb = hexToRgb(RAMP.highlight);
        // Sample well inside each half, away from the boundary the blur
        // legitimately softens.
        const darkPixel = { r: out[(10 * width + 5) * 4], g: out[(10 * width + 5) * 4 + 1], b: out[(10 * width + 5) * 4 + 2] };
        const lightPixel = { r: out[(10 * width + 35) * 4], g: out[(10 * width + 35) * 4 + 1], b: out[(10 * width + 35) * 4 + 2] };
        const dist = (a: RGB, b: RGB) => Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
        expect(dist(darkPixel, lowlightRgb)).toBeLessThan(dist(darkPixel, highlightRgb));
        expect(dist(lightPixel, highlightRgb)).toBeLessThan(dist(lightPixel, lowlightRgb));
    });

    // Regression for the second real bug report: a segmentation leak let a
    // few pixels of something unrelated (near-black signature ink, in the
    // actual screenshot) into an otherwise-fine "red painted area" mask.
    // Those pixels aren't noise around the region's true range — blurring
    // can't rescue them because the leaked patch is itself several pixels
    // wide, so its interior stays near-black even after blurring — they're
    // categorically outside the region's own observed lightness. The outlier
    // gate should fade them back toward their original color instead of
    // confidently painting them the lowlight anchor.
    function buildLeakFixture() {
        const width = 61, height = 61;
        const n = width * height;
        const baseRGBA = new Uint8ClampedArray(n * 4);
        const maskAlpha = new Uint8ClampedArray(n);
        // The genuine "red painted area": a 50x50 block, mid-gray-ish base
        // (maps to somewhere in the middle of the lowlight..highlight ramp).
        for (let y = 0; y < 50; y++) {
            for (let x = 0; x < 50; x++) {
                const i = y * width + x;
                const p = i * 4;
                baseRGBA[p] = 150; baseRGBA[p + 1] = 30; baseRGBA[p + 2] = 30; baseRGBA[p + 3] = 255;
                maskAlpha[i] = 255;
            }
        }
        // The leak: a 6x6 near-black patch, disconnected from the block
        // above (there's a gap of unmasked pixels between them), simulating
        // a few letters of ink the segmenter mistakenly pulled in.
        for (let y = 55; y < 61; y++) {
            for (let x = 55; x < 61; x++) {
                const i = y * width + x;
                const p = i * 4;
                baseRGBA[p] = 15; baseRGBA[p + 1] = 12; baseRGBA[p + 2] = 10; baseRGBA[p + 3] = 255;
                maskAlpha[i] = 255;
            }
        }
        return { width, height, baseRGBA, maskAlpha };
    }

    it("fades a leaked, categorically-wrong patch back toward its original color instead of painting it the lowlight anchor", () => {
        const { width, height, baseRGBA, maskAlpha } = buildLeakFixture();
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: RAMP.main, intensity: 100, method: "valueRamp", ramp: RAMP,
        });
        const lowlightRgb = hexToRgb(RAMP.lowlight);
        const leakPixelIdx = (58 * width + 58) * 4; // well inside the 6x6 leak patch
        const leakOut: RGB = { r: out[leakPixelIdx], g: out[leakPixelIdx + 1], b: out[leakPixelIdx + 2] };
        const leakOriginal: RGB = { r: baseRGBA[leakPixelIdx], g: baseRGBA[leakPixelIdx + 1], b: baseRGBA[leakPixelIdx + 2] };
        const dist = (a: RGB, b: RGB) => Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
        // The leak should stay much closer to its own original near-black
        // color than to the fully-saturated lowlight anchor it would have
        // gotten without the gate.
        expect(dist(leakOut, leakOriginal)).toBeLessThan(dist(leakOut, lowlightRgb));

        // The genuine region must be unaffected by the gate — it's well
        // within its own observed range, so it should still be clearly
        // recolored (far from its own original gray-red).
        const mainPixelIdx = (25 * width + 25) * 4;
        const mainOut: RGB = { r: out[mainPixelIdx], g: out[mainPixelIdx + 1], b: out[mainPixelIdx + 2] };
        const mainOriginal: RGB = { r: baseRGBA[mainPixelIdx], g: baseRGBA[mainPixelIdx + 1], b: baseRGBA[mainPixelIdx + 2] };
        expect(dist(mainOut, mainOriginal)).toBeGreaterThan(30);
    });

    // Regression for the third real bug report: with a highly saturated
    // "main" anchor (the app's own default ochre swatch, #D9A227, C*=66.7 —
    // well above anything measured in the ground-truth paintings, see
    // RAMP_MAX_CHROMA's comment), pixels near the region's own median
    // lightness came out at 94-100% HSL saturation with a channel pinned to
    // 0 — a hue-shifted, blown-out result users reported as "muito
    // saturado, muito forte, muito estranho". The chroma cap plus
    // gamut-mapped Lab->sRGB conversion should keep the result well short
    // of that, at every lightness a real photographed region actually has.
    it("keeps output saturation plausible even with a highly saturated anchor color", () => {
        const width = 20, height = 1;
        const baseRGBA = new Uint8ClampedArray(width * 4);
        const maskAlpha = new Uint8ClampedArray(width).fill(255);
        // A grayscale ramp from near-black to near-white, so every lightness
        // band gets exercised, not just one L* value.
        for (let x = 0; x < width; x++) {
            const gray = Math.round((x / (width - 1)) * 255);
            const p = x * 4;
            baseRGBA[p] = gray; baseRGBA[p + 1] = gray; baseRGBA[p + 2] = gray; baseRGBA[p + 3] = 255;
        }
        const vividRamp: RampColors = { lowlight: "#2A1E14", main: "#D9A227", highlight: "#F2E9D8" };
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: vividRamp.main, intensity: 100, method: "valueRamp", ramp: vividRamp,
        });
        for (let x = 0; x < width; x++) {
            const p = x * 4;
            const { s, l } = rgbToHsl({ r: out[p], g: out[p + 1], b: out[p + 2] });
            // Near-black and near-white are excluded: HSL saturation is
            // inherently unstable right at L=0/L=1 (a couple of L* units of
            // essentially unavoidable chroma reads as "near-100% saturated"
            // purely because the HSL formula's denominator is near zero
            // there, not because the color looks wrong) — a real physical/
            // perceptual limit, not the bug being regression-tested here.
            if (l < 0.08 || l > 0.9) continue;
            expect(s).toBeLessThan(0.75);
            // A channel pinned exactly to 0 or 255 is the tell-tale sign of
            // per-channel gamut clipping (a real photographed pigment
            // essentially never does this) — the gamut-mapped conversion
            // should back the chroma off before that happens.
            expect(out[p]).toBeGreaterThan(0);
            expect(out[p + 1]).toBeGreaterThan(0);
            expect(out[p + 2]).toBeGreaterThan(0);
        }
    });

    it("caps an anchor's contributed chroma to what the ground-truth paintings actually show, leaving an already-moderate anchor untouched", () => {
        // Same three lightness levels, two different "main" anchors: one far
        // above RAMP_MAX_CHROMA (ochre, C*=66.7), one already under it (the
        // app's blue swatch, C*=25.5) — both mapped through recolorRegion's
        // public API since capChroma itself isn't exported. Three DISTINCT
        // gray levels (not a flat region) so the middle pixel's own L*
        // lands exactly on the region's median — percentile()'s exact
        // middle sample for n=3 — which is what makes sampleRamp resolve to
        // FULL "main" chroma there (t=1 in the lowlight->main lerp): the
        // property this test needs to isolate "main"'s own contribution.
        const width = 3, height = 1;
        const baseRGBA = new Uint8ClampedArray([60, 60, 60, 255, 140, 140, 140, 255, 220, 220, 220, 255]);
        const maskAlpha = new Uint8ClampedArray([255, 255, 255]);
        function chromaAt(hex: string): number {
            const ramp: RampColors = { lowlight: "#2A1E14", main: hex, highlight: "#F2E9D8" };
            const out = recolorRegion(baseRGBA, maskAlpha, {
                width, height, targetColorHex: hex, intensity: 100, method: "valueRamp", ramp,
            });
            const lab = srgbToLab(out[4], out[5], out[6]); // middle pixel, closest to "main"
            return Math.hypot(lab.a, lab.b);
        }
        expect(chromaAt("#D9A227")).toBeLessThanOrEqual(45 + 1); // capped
        const blueChroma = chromaAt("#215C7E");
        expect(blueChroma).toBeGreaterThan(15); // not flattened toward gray
        expect(blueChroma).toBeLessThan(30); // and not pushed up toward the cap either
    });
});

describe("recolorRegion with a valueRamp gradient", () => {
    // A flat mid-grey column, 1 px wide and 20 tall: every pixel has the same
    // L*, so any difference along it can only come from the gradient.
    const width = 1, height = 20;
    const baseRGBA = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) baseRGBA.set([128, 128, 128, 255], i * 4);
    const maskAlpha = new Uint8ClampedArray(width * height).fill(255);
    const ORANGE: RampColors = { lowlight: "#7A3A12", main: "#D9822B", highlight: "#F2C48A" };
    const GREEN: RampColors = { lowlight: "#1F3A1C", main: "#5E8C4A", highlight: "#B9D3A0" };

    it("is orange at the top and green at the bottom when going down", () => {
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: ORANGE.main, intensity: 100, method: "valueRamp",
            ramp: ORANGE, gradient: { to: GREEN, direction: "down" },
        });
        const top = srgbToLab(out[0], out[1], out[2]);
        const last = (height - 1) * 4;
        const bottom = srgbToLab(out[last], out[last + 1], out[last + 2]);
        expect(top.a).toBeGreaterThan(5);     // warm: red-ward a*
        expect(bottom.a).toBeLessThan(-5);    // green: negative a*
        // and it gets steadily less red on the way down (a* is the red-green
        // axis); 1.5 of slack for gamut mapping and 8-bit rounding
        const as = Array.from({ length: height }, (_, i) => srgbToLab(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]).a);
        // Interior rows only: the first and last pixel of a 1-px-wide column
        // sit on the smoothing window's edge and come out a few units off
        // their neighbours -- the plain single ramp does the same there
        // (see the "same ramp changes nothing" case below).
        for (let i = 2; i < height - 1; i++) expect(as[i]).toBeLessThanOrEqual(as[i - 1] + 1.5);
    });

    it("keeps each pixel's own lightness (the gradient is in hue only)", () => {
        const out = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: ORANGE.main, intensity: 100, method: "valueRamp",
            ramp: ORANGE, gradient: { to: GREEN, direction: "down" },
        });
        const l0 = srgbToLab(128, 128, 128).l;
        for (let i = 0; i < height; i++) {
            const l = srgbToLab(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]).l;
            expect(Math.abs(l - l0)).toBeLessThan(2);
        }
    });

    it("reversing the direction swaps the ends; a gradient to the same ramp changes nothing", () => {
        const down = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: ORANGE.main, intensity: 100, method: "valueRamp",
            ramp: ORANGE, gradient: { to: GREEN, direction: "down" },
        });
        const up = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: GREEN.main, intensity: 100, method: "valueRamp",
            ramp: GREEN, gradient: { to: ORANGE, direction: "up" },
        });
        expect(Array.from(down)).toEqual(Array.from(up));
        const plain = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: ORANGE.main, intensity: 100, method: "valueRamp", ramp: ORANGE,
        });
        const same = recolorRegion(baseRGBA, maskAlpha, {
            width, height, targetColorHex: ORANGE.main, intensity: 100, method: "valueRamp",
            ramp: ORANGE, gradient: { to: ORANGE, direction: "right" },
        });
        expect(Array.from(same)).toEqual(Array.from(plain));
    });
});

describe("recolorRegion with a diagonal gradient", () => {
    it("down-right: the top-left corner holds the near ramp, the bottom-right the far one", () => {
        const width = 12, height = 12;
        const base = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < width * height; i++) base.set([128, 128, 128, 255], i * 4);
        const mask = new Uint8ClampedArray(width * height).fill(255);
        const out = recolorRegion(base, mask, {
            width, height, targetColorHex: "#D9822B", intensity: 100, method: "valueRamp",
            ramp: { lowlight: "#7A3A12", main: "#D9822B", highlight: "#F2C48A" },
            gradient: { to: { lowlight: "#1F3A1C", main: "#5E8C4A", highlight: "#B9D3A0" }, direction: "down-right" },
        });
        const a = (x: number, y: number) => { const p = (y * width + x) * 4; return srgbToLab(out[p], out[p + 1], out[p + 2]).a; };
        expect(a(2, 2)).toBeGreaterThan(5);
        expect(a(9, 9)).toBeLessThan(-5);
        // the other two corners sit halfway: neither as warm nor as green
        expect(a(9, 2)).toBeLessThan(a(2, 2));
        expect(a(2, 9)).toBeGreaterThan(a(9, 9));
    });
});
