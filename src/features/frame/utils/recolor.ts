// src/features/frame/utils/recolor.ts
// Pure color-math for recoloring a segmented region. Operates on plain
// RGB tuples / typed arrays — no DOM/canvas here — so it's unit-testable
// under vitest+jsdom without a real canvas (same pattern as
// utils/containedRect.ts). The React layer (RecolorFrame.tsx) is
// responsible for reading pixels out of a <canvas> and writing the result
// back.
//
// The technique: instead of flattening the whole region to one solid
// color (which reads as "painted flat"), cluster the region's existing
// colors (k-means), find the dominant cluster's hue, and shift every
// pixel's OWN hue by the same delta (dominant hue → target hue). Because
// the shift is uniform, whatever color variation already existed in the
// region (shadow/highlight/pigment-mixing — an artist rarely paints one
// area a single pure color) is preserved; only the color *family* moves.
// Saturation is blended toward the target's, lightness is left alone (that
// keeps the original shading/"volume"), and the whole thing is blended
// against the original pixel by `intensity`.
//
// Two things that premise does NOT survive contact with, both added after
// measuring against real paintings (docs/findings.md):
//
//   - A grisaille source has no color variation to preserve. Preserving each
//     pixel's own hue there just preserves compression noise, and then
//     amplifies it. Regions whose median saturation is under
//     ACHROMATIC_MAX_SAT take the target hue directly instead — a
//     lightness-mapped tint. See recolorRegion.
//   - The engine reaches less color than the artist does, and the shortfall
//     grows with lightness, not with darkness. See SATURATION_BLEND for the
//     measurements — and for why the intuitive "hold the darks back so the
//     armature stays black" refinement is not here.

import { srgbToLab, labToRgbInGamut, type Lab } from "./deltaE";

export interface RGB {
    r: number;
    g: number;
    b: number;
}

// Which color model recolorRegion uses. "hueShift" is the original engine
// (cluster the region, shift every pixel's own hue by one delta — see the
// file header). "valueRamp" is the second method: no hue math at all, the
// output color comes from three user-picked anchors (lowlight/main/
// highlight) interpolated by each pixel's OWN Lab L* — see
// recolorRegionValueRamp below for why.
export type RecolorMethod = "hueShift" | "valueRamp";

export interface HSL {
    h: number; // degrees, [0, 360)
    s: number; // [0, 1]
    l: number; // [0, 1]
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };

    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h: number;
    switch (max) {
        case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)); break;
        case gn: h = (bn - rn) / d + 2; break;
        default: h = (rn - gn) / d + 4; break;
    }
    return { h: h * 60, s, l };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
    if (s === 0) {
        const v = Math.round(l * 255);
        return { r: v, g: v, b: v };
    }
    const hue2rgb = (p: number, q: number, t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hn = h / 360;
    return {
        r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
        g: Math.round(hue2rgb(p, q, hn) * 255),
        b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
    };
}

export function hexToRgb(hex: string): RGB {
    const clean = hex.replace("#", "");
    const n = parseInt(clean.length === 3
        ? clean.split("").map(c => c + c).join("")
        : clean, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

// Shortest signed rotation from `from` to `to`, both in degrees — result is
// in (-180, 180], so a small color shift never spins the long way around.
function shortestHueDelta(from: number, to: number): number {
    return (((to - from + 540) % 360) - 180);
}

// --- k-means over RGB colors -----------------------------------------

// Deterministic seeding: sort by perceived luminance and pick k evenly
// spaced samples as starting centroids, instead of random init. Same
// input always produces the same clusters — important for tests, and
// there's no real downside for this use case (a handful of clusters over
// a few thousand region pixels).
function seedCentroids(pixels: RGB[], k: number): RGB[] {
    const luminance = (p: RGB) => 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
    const sorted = [...pixels].sort((a, b) => luminance(a) - luminance(b));
    const n = sorted.length;
    const centroids: RGB[] = [];
    for (let i = 0; i < k; i++) {
        const idx = Math.min(n - 1, Math.floor(((i + 0.5) / k) * n));
        centroids.push(sorted[idx]);
    }
    return centroids;
}

function rgbDistSq(a: RGB, b: RGB): number {
    const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
    return dr * dr + dg * dg + db * db;
}

export function assignCluster(pixel: RGB, centroids: RGB[]): number {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < centroids.length; i++) {
        const d = rgbDistSq(pixel, centroids[i]);
        if (d < bestDist) {
            bestDist = d;
            best = i;
        }
    }
    return best;
}

export interface ClusterResult {
    centroids: RGB[];
    counts: number[]; // how many sampled pixels landed in each cluster
}

export function kMeansColors(pixels: RGB[], k: number, iterations = 6): ClusterResult {
    const kEff = Math.max(1, Math.min(k, pixels.length));
    let centroids = seedCentroids(pixels, kEff);
    let counts = new Array(kEff).fill(0);

    for (let iter = 0; iter < iterations; iter++) {
        const sums = Array.from({ length: kEff }, () => ({ r: 0, g: 0, b: 0 }));
        counts = new Array(kEff).fill(0);

        for (const p of pixels) {
            const c = assignCluster(p, centroids);
            sums[c].r += p.r;
            sums[c].g += p.g;
            sums[c].b += p.b;
            counts[c]++;
        }

        centroids = centroids.map((old, i) => (
            counts[i] > 0
                ? { r: sums[i].r / counts[i], g: sums[i].g / counts[i], b: sums[i].b / counts[i] }
                : old // empty cluster: keep its previous position
        ));
    }

    return { centroids, counts };
}

// --- per-pixel recolor -------------------------------------------------

// How far a pixel's saturation is pulled toward the target's.
//
// Deliberately NOT a function of lightness. The obvious-looking refinement here
// is to hold chroma back in the darks so the black armature stays black — that
// was tried, and the ground-truth pairs in `test paintings/` (a B&W and a
// colour version of the same work, pixel-aligned) say it is wrong. Measured
// mean C* by lightness band, engine output over artist's own, at intensity 100:
//
//     L* band     15-30    30-50    50-70   70-100
//     ratio        0.87     0.74     0.64     0.48   (Dos hombres)
//     ratio        0.88     0.68     0.74     0.56   (Pizzicagnolo)
//
// The engine already lands *under* the artist everywhere, and it is closest in
// the darks — the opposite of the problem. Damping the darks pushed that band
// to 0.27-0.39 and made overall dE2000 worse (6.22 → 6.57). The real gap is the
// midtones and lights, which is what this constant addresses instead.
//
// 0.85, not the original 0.7, because that is where dE2000 against the artist
// bottoms out on both reference works — and it is an interior optimum, so it is
// a real minimum rather than the sweep running into an endpoint:
//
//     blend       0.70     0.85     1.00
//     dE (man)    6.223    5.858    5.925
//     dE (pizza)  5.865    5.652    5.878
//
// Mean chroma in the recolored regions goes 11.5 → 14.0 against the artist's
// 16.9 (man) and 13.1 → 16.0 against 18.4 (pizza).
const SATURATION_BLEND = 0.85;

export interface RecolorPixelOptions {
    // Set for an achromatic source: the pixel's own hue AND saturation carry no
    // information (both are compression noise on a grey painting), so the hue
    // comes from here and the saturation from the target alone, instead of
    // either being mixed with the pixel's own. Decided once per region — see
    // recolorRegion.
    absoluteHue?: number;
}

export function recolorPixel(
    pixel: RGB,
    hueDelta: number,
    targetSat: number,
    intensity: number,
    options: RecolorPixelOptions = {}
): RGB {
    const { absoluteHue } = options;
    const achromaticSource = absoluteHue !== undefined;
    const hsl = rgbToHsl(pixel);
    const hue = achromaticSource ? absoluteHue : hsl.h + hueDelta;
    // Mixing in the pixel's own saturation is what preserves an artist's local
    // colour variation; on a grey source that "variation" is compression noise,
    // so it is dropped. This is for correctness of the model rather than for a
    // measured gain: on the test grisailles it moved the speckle metric by less
    // than 0.01, because at 2-6% source saturation the term is tiny to begin
    // with. The speckle fix that does the work is the hue one above.
    const sourceSat = achromaticSource ? 0 : hsl.s;
    const recoloredHsl: HSL = {
        h: (hue % 360 + 360) % 360,
        s: clamp01(lerp(sourceSat, targetSat, SATURATION_BLEND)),
        l: hsl.l, // preserve original shading/"volume"
    };
    const recolored = hslToRgb(recoloredHsl);
    const t = clamp01(intensity / 100);
    return {
        r: Math.round(lerp(pixel.r, recolored.r, t)),
        g: Math.round(lerp(pixel.g, recolored.g, t)),
        b: Math.round(lerp(pixel.b, recolored.b, t)),
    };
}

// Shared by both recolor methods' region-fitting step (k-means centroids for
// hue-shift, lightness percentiles for the value ramp): a stride-sampled
// subset of the region is statistically indistinguishable from the whole
// region for either purpose, and it keeps a large selection cheap.
const MAX_CLUSTER_SAMPLE = 4000;

// --- value-ramp recolor (method 2) --------------------------------------
//
// The hue-shift engine above preserves each pixel's OWN hue, on the premise
// that hue variation in the source is the artist's own color mixing. That
// premise breaks for the case that motivated this method: a museum visit
// noticing that Torres-García's "red" areas are frequently painted with
// visibly separate brown and white strokes, not one mixed red — variation
// that shows up as LIGHTNESS variation (a grayscale/aged source has no hue
// left to carry it), which a per-pixel hue shift cannot recover no matter
// what it does with saturation.
//
// A value ramp sidesteps the question entirely: instead of asking "what was
// this pixel's hue", it asks "how light or dark was this pixel", and looks
// the answer up in a small gradient built from three anchors the user
// actually chose — lowlight, main, highlight — the same three-value block-in
// a painter reaches for before mixing anything else. The lookup axis is each
// pixel's OWN CIE L* (not the source's hue/saturation at all), so a grisaille
// source and a colored one are handled by the exact same code path — there
// is no separate achromatic branch here, because the method never looks at
// chroma to begin with.
//
// Lab, not HSL lightness: L* is built to be perceptually near-uniform (equal
// steps read as equal steps of brightness), which is why the app already
// uses it for the ΔE2000 reference reading (utils/deltaE.ts) — reusing it
// here instead of HSL's L keeps "how light is this pixel" meaning the same
// thing everywhere in the app.

export interface RampColors {
    lowlight: string; // hex, mapped to the darkest pixels in the region
    main: string;     // hex, mapped to the region's median lightness
    highlight: string; // hex, mapped to the lightest pixels in the region
}

// Anchors sit at the region's OWN 5th/50th/95th L* percentiles, not at fixed
// values (0/50/100) — a region that only spans a narrow lightness band (most
// of a shadowed fold, say) still uses the full lowlight→highlight range
// instead of collapsing onto one end of it. Percentiles rather than min/max
// so a single stray dark/light speck (a scan artifact, a pinhole of canvas
// showing through) can't stretch the whole ramp around it — same reasoning
// as the median-saturation grisaille check above.
const RAMP_LOW_PERCENTILE = 0.05;
const RAMP_HIGH_PERCENTILE = 0.95;
// Smallest allowed L* span between adjacent anchors (0-100 scale). A region
// with almost no lightness variation would otherwise divide by ~0, which
// doesn't crash (the result is clamped) but does make the map flip sharply
// right at the median — nudging the anchors apart keeps that transition a
// ramp instead of a hard step.
const RAMP_MIN_SPAN = 1;

// Linearly interpolated (not nearest-rank) so a small or sharply bimodal
// region — e.g. exactly two clusters, dark and light, no midtones at all —
// still yields three DISTINCT lo/mid/hi landmarks. Nearest-rank would round
// the median to whichever of the two clusters happens to land on an integer
// index, collapsing mid onto lo or hi and silently cutting one whole half of
// the ramp out of reach.
function percentile(sorted: number[], p: number): number {
    if (sorted.length === 1) return sorted[0];
    const pos = clamp01(p) * (sorted.length - 1);
    const lowIdx = Math.floor(pos);
    const highIdx = Math.ceil(pos);
    return lerp(sorted[lowIdx], sorted[highIdx], pos - lowIdx);
}

// Smooth (not linear) interpolation between two Lab colors — a plain lerp
// has a visible slope kink where the ramp switches from lowlight→main to
// main→highlight at the median; smoothstep's zero-derivative endpoints make
// that switch read as one continuous curve instead of two straight segments
// meeting at a corner.
function smoothstep(t: number): number {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
}

function lerpLab(from: Lab, to: Lab, t: number): Lab {
    return {
        l: lerp(from.l, to.l, t),
        a: lerp(from.a, to.a, t),
        b: lerp(from.b, to.b, t),
    };
}

// The ramp itself: given a pixel's L* and the region's own (lo, mid, hi) L*
// landmarks, find where it falls and interpolate the matching half.
// Deliberately two independent halves (lowlight..main sized by lo→mid, main..
// highlight sized by mid→hi) rather than one lerp across the full lo→hi span
// — a region that's mostly midtone with a small bright fleck of highlight
// (mid close to hi) should still pull that fleck strongly toward the
// highlight color, not dilute it because the fleck is a small fraction of
// the overall range.
function sampleRamp(
    l: number,
    lo: number,
    mid: number,
    hi: number,
    lowlight: Lab,
    main: Lab,
    highlight: Lab
): Lab {
    if (l <= mid) {
        const span = Math.max(mid - lo, RAMP_MIN_SPAN);
        return lerpLab(lowlight, main, smoothstep((l - lo) / span));
    }
    const span = Math.max(hi - mid, RAMP_MIN_SPAN);
    return lerpLab(main, highlight, smoothstep((l - mid) / span));
}

function hexToLab(hex: string): Lab {
    const { r, g, b } = hexToRgb(hex);
    return srgbToLab(r, g, b);
}

// Ceiling on how much Lab chroma a ramp anchor can contribute, regardless of
// how saturated the hex color behind it is. Measured directly against the
// ground-truth colour paintings this app calibrates against (`test
// paintings/`, both aligned B&W+colour pairs): binning every pixel of the
// COLOUR reference by its own L* and measuring C* = sqrt(a*²+b*²),
//
//     painting      L*[0,20)  L*[20,35) L*[35,50) L*[50,65) L*[65,80) L*[80,100)  max C* anywhere
//     Dos hombres     6.9       10.7      16.0      18.8      22.0      13.9         40.1
//     Pizzicagnolo    8.3       14.0      21.8      21.6      17.6      14.9         52.4
//
// chroma never exceeds ~40-52 anywhere in either reference, and the mean per
// band tops out at 18-22. DEFAULT_SWATCHES' warm colours sit well above
// that entirely on their own — ochre #D9A227 is C*=66.7, red #C2452D is
// C*=63.4 — because they were picked as UI pigment-picker colours (visually
// distinct circles in a palette grid), not as calibrated paint targets. The
// hue-shift method never hits this problem: it works in HSL and blends only
// partway toward a target's OWN saturation (SATURATION_BLEND), which tapers
// naturally with lightness. The value-ramp method has no such taper — Lab
// a/b carry no lightness information at all — so applying an anchor's full,
// unclamped chroma at a lightness far from where that hex color's own L*
// sits produced visibly oversaturated, "neon" results (confirmed via
// labToRgbInGamut's own diagnostic: the default ochre anchor pushed pixels
// near a region's own median lightness to 94-100% HSL saturation with a
// channel pinned to 0). That became the DEFAULT experience once Value Ramp
// became the default recolor method for a new layer (App.tsx).
// Capping brings a vivid pick back down to what a pigment on this canvas
// has ever actually reached, while leaving already-moderate anchors (blue
// #215C7E at C*=25.5, green #2E7256 at C*=30.2) untouched.
const RAMP_MAX_CHROMA = 45;

function capChroma(lab: Lab, maxChroma: number): Lab {
    const c = Math.hypot(lab.a, lab.b);
    if (c <= maxChroma) return lab;
    const scale = maxChroma / c;
    return { l: lab.l, a: lab.a * scale, b: lab.b * scale };
}

// --- masked box blur over the region's own lightness --------------------
//
// First cut of this method looked up EVERY pixel's own exact L* against the
// region's percentiles directly, and on a real painting that produced
// visible speckle/blotches instead of shading — measured against a
// synthetic "flat red patch + a few L* units of scan grain" fixture, that
// naive version amplified neighbor-to-neighbor color variance by ~10x. The
// cause: percentiles GUARANTEE some ~5% of a region's pixels sit below `lo`
// or above `hi` by construction — including ones whose "extremeness" is
// pure noise, not brushwork — and those clamp to the FULLY saturated
// lowlight/highlight anchor with nothing to soften them.
//
// The fix is two-part: (1) the signal that DECIDES which anchor a pixel
// leans toward is a blurred L*, so an isolated noisy pixel gets pulled back
// toward its neighbourhood before it can register as an "extreme" value —
// while a real brushstroke spanning many contiguous pixels survives the
// blur essentially untouched in its interior; (2) the pixel's own RAW
// (unblurred) L* still lands in the final output — only the ramp's hue/
// chroma (a/b) get used from the blurred lookup — same "preserve original
// shading/volume" principle recolorPixel already applies for hueShift. That
// combination brought the same synthetic fixture's amplification down to
// ~1.3-1.5x while leaving two genuinely separate brushstroke clusters (the
// motivating brown/white-inside-red case) exactly as differentiated as
// before — see recolor.test.ts.

interface RegionBBox {
    minX: number;
    minY: number;
    w: number;
    h: number;
}

function regionBBox(regionIndices: number[], width: number): RegionBBox {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const idx of regionIndices) {
        const x = idx % width;
        const y = (idx / width) | 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }
    return { minX, minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

// A tiny or narrow region (a couple of marker pixels, or the fixtures in
// recolor.test.ts) has no "isolated noise vs. real structure" distinction to
// make — every one of its pixels IS the signal. Scaling the radius to the
// region's own bounding-box diagonal fades the blur out to exactly 0 there,
// and only engages once a region is large enough to plausibly contain real
// brushwork AND grain finer than that brushwork.
//
// Both constants measured against a synthetic "flat patch + small per-pixel
// noise, no periodicity" fixture at several sizes (recolor.test.ts's own
// noise-regression fixture is one point on this curve). There is no closed-
// form answer for this in the literature either — see docs/TCC's write-up:
// noise σ can be estimated from the data (Immerkær 1996), but converting
// that into a blur radius is still an empirical choice even in the
// classics (bilateral/guided filter papers treat their spatial parameter
// the same way) — so this remains a measured, not derived, pair of numbers.
//
// Kept deliberately on the SMALLER side of what was measured (a bigger
// radius buys more noise suppression — ~1.7x amplification at a 8px cap vs
// ~1.9-2.3x here — but reads as visibly softer color transitions between
// brushstrokes). That tradeoff used to be this constant's only job; now
// that the outlier gate below catches the structural failure mode
// (segmentation leaks), the blur only has to tame per-pixel grain, so
// erring toward "less blur, a bit more residual noise tolerance" is the
// right side to sit on.
const BLUR_RADIUS_FRACTION = 0.025;
const MAX_BLUR_RADIUS = 4;

function blurRadiusFor(bbox: RegionBBox): number {
    const diag = Math.hypot(bbox.w, bbox.h);
    return Math.max(0, Math.min(MAX_BLUR_RADIUS, Math.round(diag * BLUR_RADIUS_FRACTION)));
}

// Plain 1D box sum (not average — the caller divides by its own weight sum)
// along one axis, via a running window so the cost is O(lineLength) per
// line regardless of radius. Used twice by boxSum2D below, and box sums
// along perpendicular axes compose into a 2D box sum by plain associativity
// of addition — that's what makes a separable blur equivalent to the full
// 2D window without ever materializing it.
function boxSum1D(arr: Float32Array, lineLength: number, lineCount: number, stride: number, lineStride: number, radius: number): Float32Array {
    const out = new Float32Array(arr.length);
    for (let line = 0; line < lineCount; line++) {
        const base = line * lineStride;
        let sum = 0;
        const initEnd = Math.min(radius, lineLength - 1);
        for (let i = 0; i <= initEnd; i++) sum += arr[base + i * stride];
        for (let i = 0; i < lineLength; i++) {
            out[base + i * stride] = sum;
            const addI = i + radius + 1;
            const remI = i - radius;
            if (addI < lineLength) sum += arr[base + addI * stride];
            if (remI >= 0) sum -= arr[base + remI * stride];
        }
    }
    return out;
}

function boxSum2D(arr: Float32Array, w: number, h: number, radius: number): Float32Array {
    const rowSums = boxSum1D(arr, w, h, 1, w, radius);   // sum along x within each row
    return boxSum1D(rowSums, h, w, w, 1, radius);        // sum along y within each column
}

// Returns { raw, blurred }, both Float32Arrays indexed in LOCAL bbox
// coordinates (ly*bbox.w + lx) — the only positions the caller ever queries
// are ones the mask covers. Masked normalization (dividing by how many
// in-mask neighbours actually contributed, not the full window area) keeps
// a pixel near the region's edge from being pulled toward whatever sits
// outside it — the black outline, the grey background — which would
// otherwise paint a dark/light halo along every boundary.
function computeRegionL(
    baseRGBA: Uint8ClampedArray,
    maskAlpha: Uint8ClampedArray,
    width: number,
    bbox: RegionBBox,
    radius: number
): { raw: Float32Array; blurred: Float32Array } {
    const { minX, minY, w, h } = bbox;
    const n = w * h;
    const raw = new Float32Array(n);
    const flag = new Float32Array(n);
    for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
            const gi = (minY + ly) * width + (minX + lx);
            if (maskAlpha[gi] > 0) {
                const p = gi * 4;
                const li = ly * w + lx;
                raw[li] = srgbToLab(baseRGBA[p], baseRGBA[p + 1], baseRGBA[p + 2]).l;
                flag[li] = 1;
            }
        }
    }
    if (radius <= 0) return { raw, blurred: raw };

    const numerator = new Float32Array(n);
    for (let i = 0; i < n; i++) numerator[i] = raw[i] * flag[i];
    const sumNumerator = boxSum2D(numerator, w, h, radius);
    const sumWeight = boxSum2D(flag, w, h, radius);

    const blurred = new Float32Array(n);
    for (let i = 0; i < n; i++) blurred[i] = sumWeight[i] > 0 ? sumNumerator[i] / sumWeight[i] : raw[i];
    return { raw, blurred };
}

// --- outlier gate ---------------------------------------------------------
//
// Blurring (above) protects against ISOLATED noisy pixels — it does nothing
// for a pixel that's wrong for a structural reason: a segmentation leak that
// let a few pixels of, say, near-black signature ink into a "red painted
// area" mask. Those pixels are not noise around the region's true range,
// they're categorically outside it — sometimes by tens of L* units — and
// blur alone can't rescue that (if the leaked patch is itself several pixels
// wide, its interior stays near-black after blurring too). Left alone, the
// ramp confidently paints them the fully-saturated lowlight anchor, which is
// exactly the "why did the signature turn red" symptom this fixes.
//
// The gate doesn't try to detect "this pixel is part of the wrong object" —
// it has no such information. It only asks: is this pixel's lightness far
// enough outside the region's OWN observed [lo, hi] that recoloring it with
// full confidence is unjustified? If so, fade the recolor back toward the
// original pixel instead of forcing it onto an anchor. A pixel just past
// lo/hi (the normal case — percentiles guarantee ~5% of genuine pixels sit
// there) is still fully trusted; only pixels well beyond that, in absolute
// terms relative to the region's own spread, get faded.
//
// The two margins below are a reasoned starting point, not a fitted
// constant the way SATURATION_BLEND is (that one has a docs/findings.md
// sweep against real ground-truth paintings behind it — this doesn't, there
// is no reference "list of pixels a segmenter leaked" to fit against).
// Expressed as a fraction of the region's own observed span (not an
// absolute L* number) so both a low-contrast and a high-contrast region
// scale sensibly.
const OUTLIER_MARGIN_FACTOR = 0.5; // full confidence extends this much further past lo/hi
const OUTLIER_FADE_FACTOR = 0.5;   // then fades to zero confidence over this much more

function outlierConfidence(l: number, lo: number, hi: number): number {
    const span = Math.max(hi - lo, RAMP_MIN_SPAN);
    const marginLo = lo - span * OUTLIER_MARGIN_FACTOR;
    const marginHi = hi + span * OUTLIER_MARGIN_FACTOR;
    const fadeSpan = span * OUTLIER_FADE_FACTOR;
    if (l < marginLo) return 1 - smoothstep((marginLo - l) / fadeSpan);
    if (l > marginHi) return 1 - smoothstep((l - marginHi) / fadeSpan);
    return 1;
}

// --- gradient: two ramps across the region ------------------------------
//
// "The coat goes from orange to green, top to bottom." A second ramp at the
// far end of the region, and each pixel's hue/chroma blended between the two
// by where it sits along `direction` (smoothstep, so the ends hold their
// colour). Both ramps are looked up at the SAME lo/mid/hi L* landmarks — the
// gradient is in hue only; light and shadow still come from the grey, exactly
// as in the single-ramp case. Validated before it was written here, in
// docs/TCC/experimentos/gradiente.py (E21): on a synthetic orange->green
// gradient over a real region, one ramp leaves dE2000 10.35, the gradient
// 3.14. On these two paintings' real regions it does not help (colour there
// varies in patches, not gradients: a smooth spatial change explains ~10% of
// it), which is why it is an explicit choice and not a default.
export type GradientDirection =
    | "down" | "up" | "right" | "left"
    // diagonals, named by where the far end is: "down-right" = from the
    // top-left corner to the bottom-right one
    | "down-right" | "down-left" | "up-right" | "up-left";

export interface RampGradient {
    // The ramp at the far end; the layer's own ramp is the near end.
    to: RampColors;
    // Where the far end is: "down" = the layer's ramp at the top, `to` at
    // the bottom.
    direction: GradientDirection;
}

function gradientPosition(x: number, y: number, bbox: RegionBBox, direction: GradientDirection): number {
    const tx = bbox.w > 1 ? (x - bbox.minX) / (bbox.w - 1) : 0;
    const ty = bbox.h > 1 ? (y - bbox.minY) / (bbox.h - 1) : 0;
    switch (direction) {
        case "down": return ty;
        case "up": return 1 - ty;
        case "right": return tx;
        case "left": return 1 - tx;
        case "down-right": return (tx + ty) / 2;
        case "down-left": return ((1 - tx) + ty) / 2;
        case "up-right": return (tx + (1 - ty)) / 2;
        case "up-left": return ((1 - tx) + (1 - ty)) / 2;
    }
}

function recolorRegionValueRamp(
    baseRGBA: Uint8ClampedArray,
    maskAlpha: Uint8ClampedArray,
    regionIndices: number[],
    width: number,
    ramp: RampColors,
    intensity: number,
    gradient?: RampGradient
): Uint8ClampedArray {
    const out = new Uint8ClampedArray(baseRGBA);

    const bbox = regionBBox(regionIndices, width);
    const radius = blurRadiusFor(bbox);
    const { raw, blurred } = computeRegionL(baseRGBA, maskAlpha, width, bbox, radius);

    function localIndex(globalIdx: number): number {
        const gx = globalIdx % width;
        const gy = (globalIdx / width) | 0;
        return (gy - bbox.minY) * bbox.w + (gx - bbox.minX);
    }

    // Percentiles over the BLURRED signal — see the file comment above for
    // why (an isolated noisy pixel must not get to define what "extreme"
    // means for the whole region). Same deterministic stride-sampling the
    // hue-shift path uses for its k-means fit.
    const stride = Math.max(1, Math.floor(regionIndices.length / MAX_CLUSTER_SAMPLE));
    const sampleLs: number[] = [];
    for (let i = 0; i < regionIndices.length; i += stride) {
        sampleLs.push(blurred[localIndex(regionIndices[i])]);
    }
    sampleLs.sort((a, b) => a - b);
    const lo = percentile(sampleLs, RAMP_LOW_PERCENTILE);
    const mid = percentile(sampleLs, 0.5);
    const hi = percentile(sampleLs, RAMP_HIGH_PERCENTILE);

    const lowlightLab = capChroma(hexToLab(ramp.lowlight), RAMP_MAX_CHROMA);
    const mainLab = capChroma(hexToLab(ramp.main), RAMP_MAX_CHROMA);
    const highlightLab = capChroma(hexToLab(ramp.highlight), RAMP_MAX_CHROMA);
    const far = gradient
        ? [gradient.to.lowlight, gradient.to.main, gradient.to.highlight].map(h => capChroma(hexToLab(h), RAMP_MAX_CHROMA))
        : null;

    const baseT = clamp01(intensity / 100);
    for (const idx of regionIndices) {
        const li = localIndex(idx);
        let chroma = sampleRamp(blurred[li], lo, mid, hi, lowlightLab, mainLab, highlightLab);
        if (far && gradient) {
            const end = sampleRamp(blurred[li], lo, mid, hi, far[0], far[1], far[2]);
            const s = smoothstep(gradientPosition(idx % width, (idx / width) | 0, bbox, gradient.direction));
            chroma = { ...chroma, a: lerp(chroma.a, end.a, s), b: lerp(chroma.b, end.b, s) };
        }
        // The ramp (looked up on the SMOOTHED L*) decides hue/chroma only;
        // the pixel's own RAW L* survives into the output untouched.
        // Gamut-mapped, not the plain per-channel-clamped conversion: raw L*
        // paired with a chroma drawn from a DIFFERENT lightness (the ramp
        // anchor's) isn't guaranteed to sit inside sRGB at all, and clamping
        // each channel independently there shifts hue and blows highlights/
        // shadows out — see labToRgbInGamut's own comment for the measured
        // case (this method's default ochre anchor, applied near a region's
        // own median lightness, hit 94-100% HSL saturation with a channel
        // pinned to 0 under plain clamping).
        const recolored = labToRgbInGamut({ l: raw[li], a: chroma.a, b: chroma.b });
        // Gated by the BLURRED L* — the same signal lo/hi were computed
        // from, so an ordinary noisy pixel (already pulled back toward its
        // neighborhood by the blur, same as everyone else) never falls
        // outside that range by construction. Gating on the RAW L* instead
        // was tried first and made things WORSE: raw noise routinely exceeds
        // a window built from the (necessarily tighter) blurred signal, so
        // pixels flagged "outlier" purely by chance got reverted toward
        // their own still-noisy original color while their neighbors got
        // the smooth treatment — reintroducing the exact speckle this and
        // the blur fix both exist to remove. A leak big enough to survive
        // blurring (a run of several actually-wrong pixels, not one) still
        // reads as genuinely out of range here and still gets faded.
        const t = baseT * outlierConfidence(blurred[li], lo, hi);
        const p = idx * 4;
        out[p] = Math.round(lerp(baseRGBA[p], recolored.r, t));
        out[p + 1] = Math.round(lerp(baseRGBA[p + 1], recolored.g, t));
        out[p + 2] = Math.round(lerp(baseRGBA[p + 2], recolored.b, t));
        // alpha (out[p+3]) untouched, same as the hue-shift path
    }
    return out;
}

// --- whole-region orchestration -----------------------------------------

// Below this median saturation, a region is treated as grisaille: every pixel
// takes the target hue directly instead of shifting its own.
//
// The per-pixel hue shift exists to preserve colour variation the artist put
// there. In a grey painting there is none to preserve — measured on the two
// grisaille references, the k-means clusters come back as pure lightness bands
// (l = 17/31/44/56%) whose saturation is 2.2-6.3%, i.e. JPEG chroma noise. The
// old code faithfully preserved that noise and then multiplied it by pushing
// saturation to ~68%, amplifying neighbour-to-neighbour chroma disagreement in
// flat passages by 10-19x — the visible speckle in docs/findings.md. Taking the
// target hue directly turns the operation into a lightness-mapped tint, which
// is what a grey source actually calls for. Sources with real colour keep the
// original behaviour.
const ACHROMATIC_MAX_SAT = 0.08;

export interface RecolorRegionOptions {
    width: number;
    height: number;
    targetColorHex: string;
    intensity: number; // 0–100
    clusterCount?: number;
    // Force the grisaille path on or off instead of detecting it. Only used by
    // tests; production always lets the region decide. Ignored by "valueRamp"
    // — that method never looks at source chroma, so there's no achromatic
    // special case to force either way.
    achromatic?: boolean;
    // Which color model to use — see the RecolorMethod comment above.
    // Defaults to "hueShift" (the original engine) so every existing caller
    // and test keeps behaving exactly as before.
    method?: RecolorMethod;
    // Required (and only used) when method === "valueRamp".
    ramp?: RampColors;
    // Optional, "valueRamp" only: blend toward a second ramp across the
    // region (see RampGradient). Absent = the single-ramp behaviour.
    gradient?: RampGradient;
}

// baseRGBA/maskAlpha are both length width*height*{4,1} respectively
// (maskAlpha: one alpha byte per pixel, >0 means "in the region").
// Returns a NEW RGBA buffer — never mutates the input.
export function recolorRegion(
    baseRGBA: Uint8ClampedArray,
    maskAlpha: Uint8ClampedArray,
    options: RecolorRegionOptions
): Uint8ClampedArray {
    const { width, height, targetColorHex, intensity, clusterCount = 4, achromatic, method = "hueShift", ramp, gradient } = options;
    const out = new Uint8ClampedArray(baseRGBA);
    const pixelCount = width * height;

    const regionIndices: number[] = [];
    for (let i = 0; i < pixelCount; i++) {
        if (maskAlpha[i] > 0) regionIndices.push(i);
    }
    if (regionIndices.length === 0) return out;

    if (method === "valueRamp") {
        // No ramp configured (shouldn't happen from the UI — LayerSection
        // always supplies one once "valueRamp" is selected) falls back to
        // leaving the region untouched rather than throwing, same posture
        // the empty-mask case above takes.
        if (!ramp) return out;
        return recolorRegionValueRamp(baseRGBA, maskAlpha, regionIndices, width, ramp, intensity, gradient);
    }

    // Sample (stride-based, deterministic) for fitting clusters — cheap
    // even on a large region, and small inputs (tests) just use every pixel.
    const stride = Math.max(1, Math.floor(regionIndices.length / MAX_CLUSTER_SAMPLE));
    const sample: RGB[] = [];
    for (let i = 0; i < regionIndices.length; i += stride) {
        const p = regionIndices[i] * 4;
        sample.push({ r: baseRGBA[p], g: baseRGBA[p + 1], b: baseRGBA[p + 2] });
    }

    const { centroids, counts } = kMeansColors(sample, clusterCount);
    let dominant = 0;
    for (let i = 1; i < counts.length; i++) {
        if (counts[i] > counts[dominant]) dominant = i;
    }
    const dominantHsl = rgbToHsl(centroids[dominant]);

    const target = hexToRgb(targetColorHex);
    const targetHsl = rgbToHsl(target);
    const hueDelta = shortestHueDelta(dominantHsl.h, targetHsl.h);

    // Median (not mean) over the sample, so a few saturated specks — a signature,
    // a spot of foxing, chroma noise at an edge — can't drag a grey region onto
    // the colour path.
    const sampleSats = sample.map(rgbToHsl).map(h => h.s).sort((a, b) => a - b);
    const medianSat = sampleSats[Math.floor(sampleSats.length / 2)] ?? 0;
    const isAchromatic = achromatic ?? medianSat <= ACHROMATIC_MAX_SAT;
    const pixelOptions: RecolorPixelOptions = isAchromatic ? { absoluteHue: targetHsl.h } : {};

    for (const idx of regionIndices) {
        const p = idx * 4;
        const pixel: RGB = { r: baseRGBA[p], g: baseRGBA[p + 1], b: baseRGBA[p + 2] };
        const recolored = recolorPixel(pixel, hueDelta, targetHsl.s, intensity, pixelOptions);
        out[p] = recolored.r;
        out[p + 1] = recolored.g;
        out[p + 2] = recolored.b;
        // alpha (out[p+3]) untouched — keep the base image's own alpha
    }

    return out;
}
