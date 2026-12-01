// src/features/ai/tallerPalette.ts
// The Taller's five tubes and every mixture of them, so a colour the AI
// proposed from words can be shown next to the nearest colour a Taller
// student could actually have mixed.
//
// Source: Roberto Morassi, student of the Taller from 1941 ("Retrato con
// modelo ausente", Humanidades, Univ. de Montevideo, 2004, p. 107): "cinco
// pomos de óleo: blanco, negro, rojo-siena, azul-ultramar, y amarillo-ocre",
// every colour mixed with grey "en la proporción de claridad y oscuridad que
// tenía el objeto" -- the Value Ramp's own principle. Rule base:
// docs/TCC/fontes/regras_pictoricas.json.
//
// Measured in E22 (docs/TCC/experimentos/paleta_taller.py): the real colours
// of the five reference works fit these mixtures better than an earthy
// control palette (p90 dE 2.8-6.4 vs 3.4-9.8), and snapping the colours GPT
// proposed from words to them lowers their error (median 12.9 -> 10.4).
// Same mixing model as E22: weighted geometric mean of the tubes' linear-RGB
// reflectances, weights in tenths. The tube colours are approximations of
// oil-paint samples, not spectral measurements, so this is a suggestion
// beside the AI's colour, never a silent replacement.

import { srgbToLab, deltaE2000, type Lab } from "@/features/frame/utils/deltaE";
import { hexToRgb } from "@/features/frame/utils/recolor";
import type { PlanAction, PlanColor } from "./plan";

export const TALLER_TUBES = [
    { name: "white", hex: "#F2EEE4" },
    { name: "black", hex: "#2B2926" },
    { name: "red sienna", hex: "#8A3B26" },
    { name: "ultramarine", hex: "#2B3A8E" },
    { name: "yellow ochre", hex: "#C49A3A" },
] as const;

const STEP = 10;

export interface TallerMix {
    hex: string;
    lab: Lab;
    // Tenths of each tube, in TALLER_TUBES order.
    parts: number[];
}

const toLinear = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toSrgb8 = (v: number) => {
    const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(c * 255)));
};
const hex2 = (v: number) => v.toString(16).padStart(2, "0");

function weightsSummingTo(total: number, slots: number): number[][] {
    if (slots === 1) return [[total]];
    const out: number[][] = [];
    for (let w = 0; w <= total; w++) for (const rest of weightsSummingTo(total - w, slots - 1)) out.push([w, ...rest]);
    return out;
}

let cache: TallerMix[] | null = null;

// Every mixture, built once. When two recipes give the same colour, the one
// with fewer tubes wins -- the simpler instruction to a painter.
export function tallerMixes(): TallerMix[] {
    if (cache) return cache;
    const logs = TALLER_TUBES.map(({ hex }) => {
        const { r, g, b } = hexToRgb(hex);
        return [r, g, b].map((v) => Math.log(Math.max(1e-4, toLinear(v))));
    });
    const recipes = weightsSummingTo(STEP, TALLER_TUBES.length)
        .sort((p, q) => p.filter(Boolean).length - q.filter(Boolean).length);
    const seen = new Map<string, TallerMix>();
    for (const parts of recipes) {
        const rgb = [0, 1, 2].map((ch) => toSrgb8(Math.exp(parts.reduce((s, w, i) => s + (w / STEP) * logs[i][ch], 0))));
        const hex = `#${rgb.map(hex2).join("")}`.toUpperCase();
        if (!seen.has(hex)) seen.set(hex, { hex, lab: srgbToLab(rgb[0], rgb[1], rgb[2]), parts });
    }
    cache = [...seen.values()];
    return cache;
}

// "6 white + 3 yellow ochre + 1 red sienna" -- largest part first.
export function recipeText(parts: number[]): string {
    return parts
        .map((w, i) => ({ w, name: TALLER_TUBES[i].name }))
        .filter(({ w }) => w > 0)
        .sort((a, b) => b.w - a.w)
        .map(({ w, name }) => `${w} ${name}`)
        .join(" + ");
}

export interface TallerMatch extends TallerMix {
    recipe: string;
    deltaE: number;
}

export function nearestTaller(hex: string): TallerMatch {
    const { r, g, b } = hexToRgb(hex);
    const lab = srgbToLab(r, g, b);
    let best = tallerMixes()[0];
    let bestDe = Infinity;
    for (const m of tallerMixes()) {
        const de = deltaE2000(lab, m.lab);
        if (de < bestDe) { bestDe = de; best = m; }
    }
    return { ...best, recipe: recipeText(best.parts), deltaE: bestDe };
}

// The same action with every colour the model PROPOSED moved to its nearest
// Taller mixture. Hex values the expert typed ("usuario") are never touched.
export function snapActionToTaller(a: PlanAction): PlanAction {
    const snap = (c: PlanColor | null): PlanColor | null =>
        c && c.origem === "proposta" ? { ...c, hex: nearestTaller(c.hex).hex } : c;
    return {
        ...a,
        sombra: snap(a.sombra), meio: snap(a.meio), luz: snap(a.luz),
        cor: snap(a.cor), cor_inicio: snap(a.cor_inicio), cor_fim: snap(a.cor_fim),
    };
}

export function hasProposedColour(a: PlanAction): boolean {
    return [a.sombra, a.meio, a.luz, a.cor, a.cor_inicio, a.cor_fim].some((c) => c?.origem === "proposta");
}

// The hues a Taller student could start a region from: the three coloured
// tubes and their even two-tube mixtures. The Value Ramp then does the "mix
// with grey at the object's value" part, pixel by pixel.
export function tallerHues(): { hex: string; recipe: string }[] {
    const coloured = [2, 3, 4];
    const pick = (parts: number[]) => {
        const m = tallerMixes().find((x) => x.parts.every((w, i) => w === parts[i]));
        return m ? { hex: m.hex, recipe: recipeText(m.parts) } : null;
    };
    const singles = coloured.map((i) => pick(TALLER_TUBES.map((_, j) => (j === i ? STEP : 0))));
    const pairs = [[2, 4], [4, 3], [2, 3]].map(([i, k]) => pick(TALLER_TUBES.map((_, j) => (j === i || j === k ? STEP / 2 : 0))));
    return [...singles, ...pairs].filter((x): x is { hex: string; recipe: string } => x !== null);
}
