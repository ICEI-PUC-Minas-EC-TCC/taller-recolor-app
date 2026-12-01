import { describe, it, expect } from "vitest";
import { tallerMixes, nearestTaller, recipeText, snapActionToTaller, hasProposedColour, tallerHues, TALLER_TUBES } from "./tallerPalette";
import type { PlanAction } from "./plan";

const base: PlanAction = {
    tipo: "rampa", alvos: ["casaco"], areas: [], nome_detector: null,
    sombra: null, meio: null, luz: null, cor: null, cor_inicio: null, cor_fim: null,
    direcao: null, ajuste: null, fatia: null, pergunta: null,
};

describe("tallerPalette", () => {
    it("builds every mixture of the five tubes in tenths, without duplicate colours", () => {
        const mixes = tallerMixes();
        expect(mixes.length).toBeGreaterThan(500);
        expect(mixes.length).toBeLessThanOrEqual(1001);
        expect(new Set(mixes.map((m) => m.hex)).size).toBe(mixes.length);
        for (const m of mixes) expect(m.parts.reduce((s, w) => s + w, 0)).toBe(10);
    });

    it("finds each tube as itself", () => {
        for (const t of TALLER_TUBES) {
            const m = nearestTaller(t.hex);
            expect(m.deltaE).toBeLessThan(0.5);
            expect(m.recipe).toBe(`10 ${t.name}`);
        }
    });

    it("explains a colour as a recipe, largest part first", () => {
        expect(recipeText([3, 0, 1, 0, 6])).toBe("6 yellow ochre + 3 white + 1 red sienna");
    });

    it("gives a vivid colour a nearby earthy mixture, not itself", () => {
        const m = nearestTaller("#E0201B"); // cadmium-like red
        expect(m.deltaE).toBeGreaterThan(5);
        expect(m.parts[2]).toBeGreaterThan(0); // has red sienna in it
    });

    it("snaps only the colours the model proposed, never the expert's hex", () => {
        const a: PlanAction = { ...base, meio: { hex: "#E0201B", origem: "proposta" }, sombra: { hex: "#112233", origem: "usuario" } };
        const s = snapActionToTaller(a);
        expect(s.sombra).toEqual({ hex: "#112233", origem: "usuario" });
        expect(s.meio?.hex).toBe(nearestTaller("#E0201B").hex);
        expect(s.meio?.origem).toBe("proposta");
        expect(hasProposedColour(a)).toBe(true);
        expect(hasProposedColour({ ...base, meio: { hex: "#112233", origem: "usuario" } })).toBe(false);
    });

    it("offers six starting hues: three tubes and their even pairs", () => {
        const hues = tallerHues();
        expect(hues).toHaveLength(6);
        expect(hues[0].recipe).toBe("10 red sienna");
        expect(hues[3].recipe).toMatch(/5 .* \+ 5 /);
    });
});
