// src/features/ai/plan.test.ts
// The plan -> paint translation, pinned on the shapes the model actually
// returned in T2 (docs/TCC/experimentos/ia/t2/llm/).

import { describe, it, expect } from "vitest";
import { srgbToLab } from "@/features/frame/utils/deltaE";
import { hexToRgb } from "@/features/frame/utils/recolor";
import {
    rampForAction, gradientForAction, parseDirection, adjustRamp, rampFromColor, isPaintable,
    type PlanAction,
} from "./plan";

function acao(over: Partial<PlanAction>): PlanAction {
    return {
        tipo: "rampa", alvos: ["x"], areas: [], nome_detector: null,
        sombra: null, meio: null, luz: null, cor: null, cor_inicio: null, cor_fim: null,
        direcao: null, ajuste: null, fatia: null, pergunta: null, ...over,
    };
}
const lab = (hex: string) => { const { r, g, b } = hexToRgb(hex); return srgbToLab(r, g, b); };

describe("rampForAction", () => {
    it("keeps the three hex the expert typed exactly (h1 in T2)", () => {
        const r = rampForAction(acao({
            sombra: { hex: "#3A2924", origem: "usuario" }, meio: { hex: "#56443A", origem: "usuario" },
            luz: { hex: "#907659", origem: "usuario" },
        }));
        expect(r).toEqual({ lowlight: "#3A2924", main: "#56443A", highlight: "#907659" });
    });

    it("a single colour becomes a ramp: darker shadow, lighter light, same middle", () => {
        const r = rampForAction(acao({ tipo: "correcao", cor: { hex: "#695A3C", origem: "proposta" } }))!;
        expect(r.main).toBe("#695A3C");
        expect(lab(r.lowlight).l).toBeLessThan(lab(r.main).l);
        expect(lab(r.highlight).l).toBeGreaterThan(lab(r.main).l);
    });

    it("no colour at all -> nothing to paint", () => {
        expect(rampForAction(acao({ tipo: "agrupar" }))).toBeNull();
        expect(isPaintable(acao({ tipo: "agrupar" }))).toBe(false);
        expect(isPaintable(acao({ tipo: "pergunta", pergunta: "Qual homem?" }))).toBe(false);
    });
});

describe("gradients", () => {
    it("reads the direction the way the expert says it", () => {
        expect(parseDirection("de cima para baixo")).toBe("down");
        expect(parseDirection("do vermelho escuro em cima até o ocre embaixo")).toBe("down");
        expect(parseDirection("de baixo para cima")).toBe("up");
        expect(parseDirection("da esquerda para a direita")).toBe("right");
        expect(parseDirection("right to left")).toBe("left");
        expect(parseDirection(null)).toBe("down");
        expect(parseDirection("da esquerda no topo para a direita embaixo")).toBe("down-right");
        expect(parseDirection("from bottom right to top left")).toBe("up-left");
    });

    it("p6 in T2: bege claro no alto -> marrom embaixo", () => {
        const g = gradientForAction(acao({
            tipo: "degrade", cor_inicio: { hex: "#C8B99A", origem: "proposta" },
            cor_fim: { hex: "#6B5140", origem: "proposta" }, direcao: "de cima para baixo",
        }))!;
        expect(g.direction).toBe("down");
        expect(g.from.main).toBe("#C8B99A");
        expect(g.to.main).toBe("#6B5140");
    });
});

describe("adjustRamp", () => {
    const ramp = rampFromColor("#98673A");

    it("'um pouco mais quente' moves toward yellow-orange on every slice", () => {
        const r = adjustRamp(ramp, "um pouco mais quente", null);
        expect(lab(r.main).b).toBeGreaterThan(lab(ramp.main).b);
        expect(lab(r.highlight).b).toBeGreaterThan(lab(ramp.highlight).b);
    });

    it("'as luzes claras demais, abaixa' with fatia luz only darkens the light", () => {
        const r = adjustRamp(ramp, "abaixa um pouco", "luz");
        expect(lab(r.highlight).l).toBeLessThan(lab(ramp.highlight).l);
        expect(r.main).toBe(ramp.main);
        expect(r.lowlight).toBe(ramp.lowlight);
    });

    it("'menos saturado' lowers chroma", () => {
        const r = adjustRamp(ramp, "menos saturado", "meio");
        const c = (h: string) => Math.hypot(lab(h).a, lab(h).b);
        expect(c(r.main)).toBeLessThan(c(ramp.main));
    });
});
