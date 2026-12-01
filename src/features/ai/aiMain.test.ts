// src/features/ai/aiMain.test.ts
// The main-process parts that do not need the network: the rule base loads
// with stable ids, and GPT can tell the expert's words from the local
// model's (T4b: when the local model rewrote the request, half the intents
// were lost -- so the expert's own words go, and the local lines are marked).

import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const aiMain = require("../../../ai-main.cjs") as {
    loadRules: () => { id: string; label: string; claim: string }[];
    transcript: (r: { messages: { role: string; text: string; from?: string }[]; context: object }) => string;
    studyColours: (cores: unknown, messages: { role: string; text: string }[]) => { name: string; hex: string; typed: boolean }[];
};

describe("ai-main", () => {
    it("loads the Taller rule base as R1..Rn with page labels", () => {
        const rules = aiMain.loadRules();
        expect(rules.length).toBeGreaterThanOrEqual(10);
        expect(rules[0].id).toBe("R1");
        expect(rules[0].label).toBe("Roberto Morassi, 2004, p. 107");
    });

    it("the colour study keeps valid hex only, at most three, and knows which the expert typed", () => {
        const out = aiMain.studyColours([
            { nome: "ocre", hex: "#b87333" }, { nome: "ruim", hex: "laranja" }, { nome: "repetido", hex: "#B87333" },
            { nome: "tijolo", hex: "#A0522D" }, { nome: "claro", hex: "#D9A27A" }, { nome: "quarto", hex: "#111111" },
        ], [{ role: "user", text: "ocre, ou aquele #A0522D" }]);
        expect(out).toEqual([
            { name: "ocre", hex: "#B87333", typed: false },
            { name: "tijolo", hex: "#A0522D", typed: true },
            { name: "claro", hex: "#D9A27A", typed: false },
        ]);
    });

    it("no study when the expert typed a whole ramp: that is a decision, not options", () => {
        const msgs = [{ role: "user", text: "sombra #3B2418, meio #8A3B26, luz #C98A6A" }];
        expect(aiMain.studyColours([{ nome: "sombra", hex: "#3B2418" }], msgs)).toEqual([]);
    });

    it("marks local-model lines apart from the expert's and from GPT's own", () => {
        const t = aiMain.transcript({
            messages: [
                { role: "user", text: "a placa é vermelha" },
                { role: "assistant", text: "perto do vermelho-siena?", from: "local" },
                { role: "user", text: "isso" },
                { role: "assistant", text: "1 action" },
            ],
            context: { layers: [], areas: [{ n: 1, description: "no meio" }] },
        });
        expect(t).toContain("Especialista: a placa é vermelha");
        expect(t).toContain("Assistente local: perto do vermelho-siena?");
        expect(t).toContain("Especialista: isso");
        expect(t).toContain("Você (antes): 1 action");
        expect(t).toContain("  1: no meio");
    });
});
