// src/features/ai/AiSection.test.tsx
// The assistant's block, pinned on what a person meets: without a key it
// only asks for one; a plan arrives as cards; nothing paints without a
// selection to paint; a colour the model chose from words is marked as a
// proposal; a question is shown as a question, with nothing to apply.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AiSection from "./AiSection";
import { pendingForGpt, type AiTurn, type PlanCard } from "./turns";
import { studyAction, type PlanAction } from "./plan";

function acao(over: Partial<PlanAction>): PlanAction {
    return {
        tipo: "rampa", alvos: ["placa SALE E TABACCHI"], areas: [], nome_detector: "shop sign",
        sombra: { hex: "#4A1F17", origem: "proposta" }, meio: { hex: "#8A3A2A", origem: "proposta" },
        luz: { hex: "#B5654A", origem: "proposta" }, cor: null, cor_inicio: null, cor_fim: null,
        direcao: null, ajuste: null, fatia: null, pergunta: null, ...over,
    };
}
const card = (action: PlanAction, state: PlanCard["state"] = "open"): PlanCard => ({ id: Math.random().toString(), action, state });
const noop = () => {};

function renderSection(over: Partial<React.ComponentProps<typeof AiSection>> = {}) {
    return render(
        <AiSection
            status={{ hasKey: true, canEncrypt: true, replay: false }}
            turns={[]}
            busy={false}
            error={null}
            selectedAreas={0}
            hasActiveLayer={false}
            onSaveKey={noop} onClearKey={noop} onSend={noop} onApply={noop} onFind={noop} onDismiss={noop}
            {...over}
        />
    );
}

describe("AiSection", () => {
    it("without a key, only asks for one", () => {
        const onSaveKey = vi.fn();
        renderSection({ status: { hasKey: false, canEncrypt: true, replay: false }, onSaveKey });
        expect(screen.queryByLabelText("Message to the colour assistant")).toBeNull();
        fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-abc" } });
        fireEvent.click(screen.getByRole("button", { name: /save/i }));
        expect(onSaveKey).toHaveBeenCalledWith("sk-abc");
    });

    it("Enter sends the message", () => {
        const onSend = vi.fn();
        renderSection({ onSend, selectedAreas: 2 });
        const box = screen.getByLabelText("Message to the colour assistant");
        fireEvent.change(box, { target: { value: "a 1 é terra vermelha" } });
        fireEvent.keyDown(box, { key: "Enter" });
        expect(onSend).toHaveBeenCalledWith("a 1 é terra vermelha");
    });

    it("a plan card cannot paint until something is selected", () => {
        const onApply = vi.fn();
        const turns: AiTurn[] = [
            { message: { role: "user", text: "vermelho terroso" }, cards: [] },
            { message: { role: "assistant", text: "1 action" }, cards: [card(acao({}))] },
        ];
        const { rerender } = renderSection({ turns, onApply, selectedAreas: 0 });
        const apply = screen.getByRole("button", { name: /apply to/i });
        expect(apply).toBeDisabled();
        expect(screen.getByText(/select an area first, or pick a layer/i)).toBeInTheDocument();
        rerender(
            <AiSection status={{ hasKey: true, canEncrypt: true, replay: false }} turns={turns} busy={false} error={null}
                selectedAreas={2} hasActiveLayer={false} onSaveKey={noop} onClearKey={noop} onSend={noop}
                onApply={onApply} onFind={noop} onDismiss={noop} />
        );
        fireEvent.click(screen.getByRole("button", { name: "Apply to all 2 areas" }));
        expect(onApply).toHaveBeenCalledTimes(1);
    });

    it("with nothing selected but a layer active, the card repaints that layer", () => {
        const onApply = vi.fn();
        const turns: AiTurn[] = [{ message: { role: "assistant", text: "1 action" }, cards: [card(acao({}))] }];
        renderSection({ turns, onApply, selectedAreas: 0, hasActiveLayer: true, layerTarget: "Placa" });
        fireEvent.click(screen.getByRole("button", { name: 'Apply to layer "Placa"' }));
        expect(onApply).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText("Message to the colour assistant")).toHaveAttribute("placeholder", expect.stringMatching(/About layer "Placa"/));
    });

    it("an action about specific areas says which", () => {
        const turns: AiTurn[] = [{ message: { role: "assistant", text: "2 actions" }, cards: [card(acao({ areas: [1] }))] }];
        renderSection({ turns, selectedAreas: 2 });
        expect(screen.getByRole("button", { name: "Apply to areas 1" })).toBeEnabled();
    });

    it("colours from words are marked as proposals; typed hex are not", () => {
        const turns: AiTurn[] = [{
            message: { role: "assistant", text: "1 action" },
            cards: [card(acao({ sombra: { hex: "#3A2924", origem: "usuario" } }))],
        }];
        renderSection({ turns });
        expect(screen.getByTitle(/shadow: #3A2924$/)).toBeInTheDocument();
        expect(screen.getByTitle(/mid: #8A3A2A \(proposed/)).toBeInTheDocument();
    });

    it("Find offers the detector name", () => {
        const onFind = vi.fn();
        const turns: AiTurn[] = [{ message: { role: "assistant", text: "1 action" }, cards: [card(acao({}))] }];
        renderSection({ turns, onFind });
        fireEvent.click(screen.getByRole("button", { name: /find/i }));
        expect(onFind).toHaveBeenCalledTimes(1);
    });

    it("proposed colours can be swapped for Taller mixtures before applying; typed hex stay", () => {
        const onApply = vi.fn();
        const turns: AiTurn[] = [{
            message: { role: "assistant", text: "1 action" },
            cards: [card(acao({ sombra: { hex: "#3A2924", origem: "usuario" }, meio: { hex: "#E0201B", origem: "proposta" } }))],
        }];
        renderSection({ turns, onApply, selectedAreas: 1 });
        fireEvent.click(screen.getByRole("button", { name: "Taller" }));
        expect(screen.getByText(/mid: .*red sienna/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Apply to the selection" }));
        const applied = onApply.mock.calls[0][0] as PlanCard;
        expect(applied.action.sombra).toEqual({ hex: "#3A2924", origem: "usuario" });
        expect(applied.action.meio?.hex).not.toBe("#E0201B");
    });

    it("no colour choice when every colour was typed by the expert", () => {
        const turns: AiTurn[] = [{
            message: { role: "assistant", text: "1 action" },
            cards: [card(acao({ sombra: null, luz: null, meio: { hex: "#3A2924", origem: "usuario" } }))],
        }];
        renderSection({ turns, selectedAreas: 1 });
        expect(screen.queryByRole("button", { name: "Taller" })).toBeNull();
    });

    const local = { available: true, model: "qwen2.5:7b" };
    const chatTurns: AiTurn[] = [
        { message: { role: "user", text: "a placa é vermelha" }, cards: [] },
        { message: { role: "assistant", text: "Área 1 em vermelho, perto do vermelho-siena [R1]?", from: "local" }, cards: [],
            sources: [{ id: "R1", label: "Roberto Morassi, 2004, p. 107", claim: "cinco tubos" }] },
        { message: { role: "user", text: "isso, bem apagado" }, cards: [] },
        { message: { role: "assistant", text: "Pode enviar ao GPT.", from: "local" }, cards: [] },
    ];

    it("with a local model, the chat works without a key; the key is asked for only at Send to GPT", () => {
        renderSection({ status: { hasKey: false, canEncrypt: true, replay: false }, local, onSendToGpt: noop, turns: chatTurns });
        expect(screen.getByLabelText("Message to the colour assistant")).toBeInTheDocument();
        expect(screen.getByText("[R1] Roberto Morassi, 2004, p. 107")).toHaveAttribute("title", "cinco tubos");
        expect(screen.queryByRole("button", { name: /send to gpt/i })).toBeNull();
        expect(screen.getByLabelText("API key")).toBeInTheDocument();
    });

    it("Send to GPT says what goes: the expert's messages and the numbered photo", () => {
        const onSendToGpt = vi.fn();
        renderSection({ local, onSendToGpt, turns: chatTurns, selectedAreas: 2 });
        expect(screen.getByText(/Your 2 messages \+ the photo with 2 areas numbered/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /send to gpt/i }));
        expect(onSendToGpt).toHaveBeenCalledTimes(1);
    });

    it("once sent, only messages after the send are pending", () => {
        const turns: AiTurn[] = [
            ...chatTurns,
            { message: { role: "user", text: "your 2 messages" }, cards: [], sentToGpt: true },
            { message: { role: "assistant", text: "1 action: Three values." }, cards: [] },
        ];
        renderSection({ local, onSendToGpt: noop, turns });
        expect(screen.queryByRole("button", { name: /send to gpt/i })).toBeNull();
        expect(screen.getByText("To GPT")).toBeInTheDocument();
        expect(pendingForGpt(turns)).toHaveLength(0);
        const more: AiTurn[] = [...turns, { message: { role: "user", text: "a 2 é ocre" }, cards: [] },
            { message: { role: "assistant", text: "Área 2 em ocre.", from: "local" }, cards: [] }];
        expect(pendingForGpt(more).map((t) => t.message.text)).toEqual(["a 2 é ocre", "Área 2 em ocre."]);
    });

    it("a colour-study option is labelled as an option and paints the selection like a plan", () => {
        const onApply = vi.fn();
        const turns: AiTurn[] = [{
            message: { role: "assistant", text: "Duas opções.", from: "local" },
            cards: [{ id: "s1", action: studyAction("ocre alaranjado", "#B87333", false), state: "open", study: true }],
        }];
        renderSection({ local: { available: true, model: "qwen2.5:7b" }, onSendToGpt: noop, onApply, turns, selectedAreas: 1 });
        expect(screen.getByText("Colour option")).toBeInTheDocument();
        expect(screen.getByTitle(/mid: #B87333 \(proposed/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Apply to the selection" }));
        expect(onApply).toHaveBeenCalledTimes(1);
    });

    it("an adjustment needs a layer, not a selection", () => {
        const turns: AiTurn[] = [{
            message: { role: "assistant", text: "1 action" },
            cards: [card(acao({ tipo: "ajuste", ajuste: "um pouco mais quente", sombra: null, meio: null, luz: null, nome_detector: null }))],
        }];
        renderSection({ turns, selectedAreas: 0, hasActiveLayer: true });
        expect(screen.getByRole("button", { name: "Apply to layer" })).toBeEnabled();
    });
});
