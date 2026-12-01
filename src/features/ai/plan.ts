// src/features/ai/plan.ts
// The AI colour plan: what the language model returns, and how each action
// becomes something the app already knows how to paint.
//
// The model never paints and never sees colour (docs/revisao-ia-chat-cor.md:
// asked to see hue in a grey photograph it answers "grey" for what is brown,
// E19). It turns the expert's sentence into these actions; everything below
// is deterministic. Tested on 16 expert-style sentences (T2): the right
// action 44-47/48, the region 48/48, and every hex the expert typed kept
// exactly (12/12). Colours given in words come back as proposals (dE ~13 from
// the real paint), so the UI shows them as swatches to check, never applies
// them silently.

import { srgbToLab, labToRgbInGamut, type Lab } from "@/features/frame/utils/deltaE";
import { hexToRgb, type RampColors, type GradientDirection } from "@/features/frame/utils/recolor";
import { DEFAULT_RAMP_LOWLIGHT, DEFAULT_RAMP_HIGHLIGHT } from "@/features/sidebar/palette";

export interface PlanColor {
    hex: string;
    // "usuario" = the expert typed this hex; "proposta" = the model chose it
    // from words, to be checked.
    origem: "usuario" | "proposta";
}

export type PlanActionType = "rampa" | "correcao" | "degrade" | "agrupar" | "ajuste" | "pergunta";

export interface PlanAction {
    tipo: PlanActionType;
    alvos: string[];
    // Which of the numbered selected areas this action is about; empty =
    // all of them (or the whole selection).
    areas: number[];
    // A short English noun phrase for the object detector (Auto Segment >
    // By names), when the target is a thing that has a name.
    nome_detector: string | null;
    sombra: PlanColor | null;
    meio: PlanColor | null;
    luz: PlanColor | null;
    cor: PlanColor | null;
    cor_inicio: PlanColor | null;
    cor_fim: PlanColor | null;
    direcao: string | null;
    ajuste: string | null;
    fatia: "sombra" | "meio" | "luz" | null;
    pergunta: string | null;
}

export interface Plan {
    acoes: PlanAction[];
}

// --- colour helpers --------------------------------------------------------

function toHex({ r, g, b }: { r: number; g: number; b: number }): string {
    const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function hexToLab(hex: string): Lab {
    const { r, g, b } = hexToRgb(hex);
    return srgbToLab(r, g, b);
}

function labToHex(lab: Lab): string {
    return toHex(labToRgbInGamut(lab));
}

function mix(hexA: string, hexB: string, t: number): string {
    const a = hexToLab(hexA), b = hexToLab(hexB);
    return labToHex({ l: a.l + (b.l - a.l) * t, a: a.a + (b.a - a.a) * t, b: a.b + (b.b - a.b) * t });
}

export function isHex(s: string | null | undefined): s is string {
    return !!s && /^#[0-9a-fA-F]{6}$/.test(s.trim());
}

// A single colour, turned into the three painter's values the Value Ramp
// needs: the colour itself in the middle, its shadow and light leaning toward
// the app's default dark and light anchors -- the same "mixed toward
// black/white, not a chosen hue" idea those defaults encode (palette.ts).
export function rampFromColor(main: string): RampColors {
    return {
        lowlight: mix(main, DEFAULT_RAMP_LOWLIGHT, 0.55),
        main: main.toUpperCase(),
        highlight: mix(main, DEFAULT_RAMP_HIGHLIGHT, 0.55),
    };
}

// One option of the local model's colour study, as an action the card and
// "Apply" already understand: a three-value ramp around the colour. The
// shadow and light are derived (rampFromColor), so they count as proposals
// even when the expert typed the middle.
export function studyAction(name: string, hex: string, typed: boolean): PlanAction {
    const ramp = rampFromColor(hex);
    return {
        tipo: "rampa", alvos: [name], areas: [], nome_detector: null,
        sombra: { hex: ramp.lowlight, origem: "proposta" },
        meio: { hex: ramp.main, origem: typed ? "usuario" : "proposta" },
        luz: { hex: ramp.highlight, origem: "proposta" },
        cor: null, cor_inicio: null, cor_fim: null, direcao: null, ajuste: null, fatia: null, pergunta: null,
    };
}

// --- action -> what to paint ------------------------------------------------

// The ramp an action asks for, or null when it carries no colour (agrupar
// without one, ajuste, pergunta). Missing slots are filled from the middle.
export function rampForAction(a: PlanAction): RampColors | null {
    const mid = a.meio?.hex ?? a.cor?.hex ?? a.cor_inicio?.hex ?? null;
    if (!isHex(mid)) {
        if (isHex(a.sombra?.hex) && isHex(a.luz?.hex)) return { lowlight: a.sombra!.hex.toUpperCase(), main: mix(a.sombra!.hex, a.luz!.hex, 0.5), highlight: a.luz!.hex.toUpperCase() };
        return null;
    }
    const base = rampFromColor(mid);
    return {
        lowlight: isHex(a.sombra?.hex) ? a.sombra!.hex.toUpperCase() : base.lowlight,
        main: base.main,
        highlight: isHex(a.luz?.hex) ? a.luz!.hex.toUpperCase() : base.highlight,
    };
}

// "de cima para baixo", "top to bottom", "para a direita"... -> the far end.
export function parseDirection(text: string | null | undefined): GradientDirection {
    const t = (text ?? "").toLowerCase();
    const at = (re: RegExp) => { const m = re.exec(t); return m ? m.index : -1; };
    const top = at(/cima|topo|alto|top|up\b|above/), bottom = at(/baixo|embaixo|base|bottom|down|below/);
    const left = at(/esquerd|left/), right = at(/direit|right/);
    // Diagonal: both a vertical and a horizontal pair, e.g. "da esquerda no
    // topo para a direita embaixo". The far end is the later word of each pair.
    if (top >= 0 && bottom >= 0 && left >= 0 && right >= 0) {
        const v = top < bottom ? "down" : "up";
        const h = left < right ? "right" : "left";
        return `${v}-${h}` as GradientDirection;
    }
    if (top >= 0 && bottom >= 0) return top < bottom ? "down" : "up";
    if (left >= 0 && right >= 0) return left < right ? "right" : "left";
    if (bottom >= 0) return "down";
    if (top >= 0) return "up";
    if (right >= 0) return "right";
    if (left >= 0) return "left";
    return "down";
}

export interface GradientPaint {
    from: RampColors;
    to: RampColors;
    direction: GradientDirection;
}

export function gradientForAction(a: PlanAction): GradientPaint | null {
    if (!isHex(a.cor_inicio?.hex) || !isHex(a.cor_fim?.hex)) return null;
    return {
        from: rampFromColor(a.cor_inicio!.hex),
        to: rampFromColor(a.cor_fim!.hex),
        direction: parseDirection(a.direcao),
    };
}

// --- relative adjustments ---------------------------------------------------

// "mais quente", "um pouco mais escuro", "less saturated"... applied in Lab
// to one slice of an existing ramp, or to all three. Small steps on purpose:
// the expert says it again if it was not enough, and every step is visible.
const STEP_L = 8;
const STEP_WARM = 7;
const STEP_CHROMA = 0.2;

export function adjustRamp(ramp: RampColors, ajuste: string, fatia: PlanAction["fatia"]): RampColors {
    const t = ajuste.toLowerCase();
    const less = /menos|less|reduz|diminu/.test(t);
    const op = (lab: Lab): Lab => {
        let { l, a, b } = lab;
        if (/escur|dark|abaix/.test(t)) l -= STEP_L;
        if (/clar|light|bright|clareia/.test(t) && !/escur/.test(t)) l += STEP_L;
        if (/quent|warm/.test(t)) { a += STEP_WARM * 0.4; b += STEP_WARM; }
        if (/fri[oa]|cool|cold/.test(t)) { a -= STEP_WARM * 0.2; b -= STEP_WARM; }
        if (/satur|vivo|vibrant|intens/.test(t) || /apagad|acinzent|muted|dull/.test(t)) {
            const down = less || /apagad|acinzent|muted|dull/.test(t);
            const k = down ? 1 - STEP_CHROMA : 1 + STEP_CHROMA;
            a *= k; b *= k;
        }
        return { l: Math.max(0, Math.min(100, l)), a, b };
    };
    const slot = (hex: string, which: "sombra" | "meio" | "luz") =>
        !fatia || fatia === which ? labToHex(op(hexToLab(hex))) : hex;
    return {
        lowlight: slot(ramp.lowlight, "sombra"),
        main: slot(ramp.main, "meio"),
        highlight: slot(ramp.highlight, "luz"),
    };
}

// --- for the UI -------------------------------------------------------------

export const ACTION_LABEL: Record<PlanActionType, string> = {
    rampa: "Three values",
    correcao: "Correction",
    degrade: "Gradient",
    agrupar: "Same paint",
    ajuste: "Adjust",
    pergunta: "Question",
};

// Every colour an action carries, in reading order, for its swatch row.
export function actionColors(a: PlanAction): { label: string; color: PlanColor }[] {
    const out: { label: string; color: PlanColor }[] = [];
    const push = (label: string, c: PlanColor | null) => { if (c && isHex(c.hex)) out.push({ label, color: c }); };
    push("shadow", a.sombra);
    push("mid", a.meio);
    push("light", a.luz);
    push("colour", a.cor);
    push("from", a.cor_inicio);
    push("to", a.cor_fim);
    return out;
}

// Whether "Apply" can do something with this action as it stands.
export function isPaintable(a: PlanAction): boolean {
    if (a.tipo === "degrade") return gradientForAction(a) !== null;
    if (a.tipo === "ajuste") return !!a.ajuste;
    if (a.tipo === "pergunta") return false;
    return rampForAction(a) !== null;
}
