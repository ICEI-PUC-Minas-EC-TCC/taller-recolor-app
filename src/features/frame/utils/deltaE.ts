// src/features/frame/utils/deltaE.ts
// CIEDE2000 color-difference, for the Reference/ΔE card (RightSidebar
// ReferenceSection). Real color science, not a stand-in for the numbers the
// design mockup shows — see the redesign plan's "explicit scope cuts": we
// only show a ΔE reading when a real reference image is loaded and
// pixel-aligned with the base image, never a fabricated figure.

export interface Lab {
    l: number;
    a: number;
    b: number;
}

function srgbChannelToLinear(c: number): number {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

// D65 reference white (0-100 scale), matching the matrix below.
const XN = 95.047;
const YN = 100.0;
const ZN = 108.883;

function labF(t: number): number {
    const delta = 6 / 29;
    return t > delta ** 3 ? Math.cbrt(t) : t / (3 * delta * delta) + 4 / 29;
}

// sRGB (0-255 per channel) → CIE Lab (D65).
export function srgbToLab(r: number, g: number, b: number): Lab {
    const rl = srgbChannelToLinear(r);
    const gl = srgbChannelToLinear(g);
    const bl = srgbChannelToLinear(b);

    const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) * 100;
    const y = (0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl) * 100;
    const z = (0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl) * 100;

    const fx = labF(x / XN);
    const fy = labF(y / YN);
    const fz = labF(z / ZN);

    return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

function labFInv(t: number): number {
    const delta = 6 / 29;
    return t > delta ? t ** 3 : 3 * delta * delta * (t - 4 / 29);
}

function linearToSrgbChannel(c: number): number {
    const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, v)) * 255);
}

// Lab (D65) → linear-light sRGB, UNCLAMPED — the standard sRGB/D65
// XYZ→linear-RGB matrix (Bruce Lindbloom), inverse of the one srgbToLab
// uses. Split out from labToRgb below so a caller can tell whether a given
// Lab color actually fits in the sRGB gamut before deciding how to bring it
// back in, instead of the clamping happening silently per-channel.
function labToLinearRgb(l: number, a: number, b: number): { rl: number; gl: number; bl: number } {
    const fy = (l + 16) / 116;
    const fx = fy + a / 500;
    const fz = fy - b / 200;

    const x = XN * labFInv(fx);
    const y = YN * labFInv(fy);
    const z = ZN * labFInv(fz);

    const xn = x / 100, yn = y / 100, zn = z / 100;
    return {
        rl: 3.2404542 * xn - 1.5371385 * yn - 0.4985314 * zn,
        gl: -0.9692660 * xn + 1.8760108 * yn + 0.0415560 * zn,
        bl: 0.0556434 * xn - 0.2040259 * yn + 1.0572252 * zn,
    };
}

// CIE Lab (D65) → sRGB (0-255 per channel, clamped independently). Inverse
// of srgbToLab. Needed by the value-ramp recolor method (utils/recolor.ts):
// it builds its output color in Lab (interpolating along L* between the
// lowlight/main/highlight anchors) and has to come back to sRGB to paint
// the canvas.
//
// Clamping each channel independently is only correct when the color is
// already inside the gamut — otherwise it silently shifts hue (whichever
// channel overshoots gets cut, the other two don't move to compensate) and
// can look badly oversaturated. See labToRgbInGamut below for the case that
// actually needs to handle an out-of-gamut input.
export function labToRgb({ l, a, b }: Lab): { r: number; g: number; b: number } {
    const { rl, gl, bl } = labToLinearRgb(l, a, b);
    return {
        r: linearToSrgbChannel(rl),
        g: linearToSrgbChannel(gl),
        b: linearToSrgbChannel(bl),
    };
}

function linearInGamut(rl: number, gl: number, bl: number): boolean {
    const eps = 1e-4;
    return rl >= -eps && rl <= 1 + eps && gl >= -eps && gl <= 1 + eps && bl >= -eps && bl <= 1 + eps;
}

// Lab → sRGB, gamut-mapped by reducing chroma instead of clamping channels.
//
// The value-ramp method (utils/recolor.ts) builds its output as (this
// pixel's own L*, chroma looked up from a ramp anchor). Nothing guarantees
// that pair is representable in sRGB — an anchor's a/b was only ever chosen
// to look right at ITS OWN lightness, and sRGB's gamut narrows sharply near
// black and white. Applying a midtone anchor's full chroma to a highlight
// pixel routinely landed outside the gamut in practice: measured on the
// default ochre "main" anchor (#D9A227, L*≈70) mapped onto pixels around
// L*≈50-55, plain per-channel clamping (labToRgb) produced saturation
// spiking to 94-100% with one channel pinned at 0 — a hue-shifted, blown-out
// result, not "a slightly less accurate ochre". That is what read as "muito
// saturado, muito forte, muito estranho".
//
// The fix keeps L* and hue exactly as specified and only pulls chroma (a,b,
// scaled together so hue angle doesn't move) back toward grey — binary
// search for the largest scale in [0,1] that stays in gamut. Grey (a=b=0)
// is representable at every L*, so 0 is always a safe lower bound.
export function labToRgbInGamut({ l, a, b }: Lab): { r: number; g: number; b: number } {
    const atFull = labToLinearRgb(l, a, b);
    if (linearInGamut(atFull.rl, atFull.gl, atFull.bl)) {
        return { r: linearToSrgbChannel(atFull.rl), g: linearToSrgbChannel(atFull.gl), b: linearToSrgbChannel(atFull.bl) };
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        const { rl, gl, bl } = labToLinearRgb(l, a * mid, b * mid);
        if (linearInGamut(rl, gl, bl)) lo = mid; else hi = mid;
    }
    const { rl, gl, bl } = labToLinearRgb(l, a * lo, b * lo);
    return { r: linearToSrgbChannel(rl), g: linearToSrgbChannel(gl), b: linearToSrgbChannel(bl) };
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

// CIEDE2000, per Sharma/Wu/Dalal 2005 (kL=kC=kH=1). Operates on Lab
// directly so it can be unit-tested independent of the sRGB conversion.
export function deltaE2000(c1: Lab, c2: Lab): number {
    const { l: L1, a: a1, b: b1 } = c1;
    const { l: L2, a: a2, b: b2 } = c2;

    const C1 = Math.sqrt(a1 * a1 + b1 * b1);
    const C2 = Math.sqrt(a2 * a2 + b2 * b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Cbar ** 7;
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + 25 ** 7)));

    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.sqrt(a1p * a1p + b1 * b1);
    const C2p = Math.sqrt(a2p * a2p + b2 * b2);

    const h1p = C1p === 0 ? 0 : (Math.atan2(b1, a1p) * DEG + 360) % 360;
    const h2p = C2p === 0 ? 0 : (Math.atan2(b2, a2p) * DEG + 360) % 360;

    const dLp = L2 - L1;
    const dCp = C2p - C1p;

    let dhp: number;
    if (C1p * C2p === 0) {
        dhp = 0;
    } else if (Math.abs(h2p - h1p) <= 180) {
        dhp = h2p - h1p;
    } else if (h2p - h1p > 180) {
        dhp = h2p - h1p - 360;
    } else {
        dhp = h2p - h1p + 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * RAD);

    const Lbarp = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;

    let hbarp: number;
    if (C1p * C2p === 0) {
        hbarp = h1p + h2p;
    } else if (Math.abs(h1p - h2p) <= 180) {
        hbarp = (h1p + h2p) / 2;
    } else if (h1p + h2p < 360) {
        hbarp = (h1p + h2p + 360) / 2;
    } else {
        hbarp = (h1p + h2p - 360) / 2;
    }

    const T =
        1 -
        0.17 * Math.cos((hbarp - 30) * RAD) +
        0.24 * Math.cos(2 * hbarp * RAD) +
        0.32 * Math.cos((3 * hbarp + 6) * RAD) -
        0.2 * Math.cos((4 * hbarp - 63) * RAD);

    const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
    const Cbarp7 = Cbarp ** 7;
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + 25 ** 7));
    const SL = 1 + (0.015 * (Lbarp - 50) ** 2) / Math.sqrt(20 + (Lbarp - 50) ** 2);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin(2 * dTheta * RAD) * RC;

    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;

    return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

export function deltaE2000Rgb(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
    return deltaE2000(srgbToLab(r1, g1, b1), srgbToLab(r2, g2, b2));
}

// Mean ΔE2000 between two same-size RGBA buffers, sampled only where `mask`
// is non-zero (the active layer's region) — used by ReferenceSection to
// compare the recolored composite against a loaded reference photo.
// Returns null if there's nothing to sample (empty mask).
export function meanDeltaE(
    a: Uint8ClampedArray,
    b: Uint8ClampedArray,
    mask: Uint8ClampedArray
): number | null {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const p = i * 4;
        sum += deltaE2000Rgb(a[p], a[p + 1], a[p + 2], b[p], b[p + 1], b[p + 2]);
        count++;
    }
    return count === 0 ? null : sum / count;
}
