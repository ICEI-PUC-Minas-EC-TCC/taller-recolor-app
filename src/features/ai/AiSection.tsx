// src/features/ai/AiSection.tsx
// The AI colour assistant's block in the inspector: a conversation and the
// colour plan it produces. Contextual like the rest of the inspector -- it
// sits below the layers it adds to, and reads what is selected right now.
//
// The workflow it is built around (docs/revisao-ia-chat-cor.md): the expert
// SELECTS the areas (click, Ctrl/Shift-click to add -- numbered on the
// canvas), then says what they are ("a 1 é terra vermelha, a 2 ocre"). The
// model turns that into actions; nothing is painted until the expert presses
// Apply on an action, and colours the model chose from words are marked
// "proposed" so they get looked at before they get used.
//
// With a local model installed, the conversation is free: it answers and
// cites the Taller rules it used. Only "Send to GPT" spends money, and it
// sends the expert's own words.

import React, { useEffect, useRef, useState } from "react";
import { MdSend, MdKey, MdSearch, MdClose, MdCheck } from "react-icons/md";
import { ACTION_LABEL, actionColors, isPaintable, type PlanAction } from "./plan";
import { hasProposedColour, nearestTaller, snapActionToTaller } from "./tallerPalette";
import type { AiKeyStatus, AiLocalStatus, AiSource } from "@/services/ai";
import { pendingForGpt, type PlanCard, type AiTurn } from "./turns";

export type { PlanCard, AiTurn };

interface AiSectionProps {
    status: AiKeyStatus | null;
    // The free local model that talks first; null/unavailable = every
    // message goes straight to GPT, as before.
    local?: AiLocalStatus | null;
    turns: AiTurn[];
    busy: boolean;
    error: string | null;
    selectedAreas: number;
    hasActiveLayer: boolean;
    // Nothing selected but a layer active: the assistant talks about, and
    // repaints, that layer (its name).
    layerTarget?: string | null;
    onSaveKey: (key: string) => void;
    onClearKey: () => void;
    onSend: (text: string) => void;
    onSendToGpt?: () => void;
    onApply: (card: PlanCard) => void;
    onFind: (card: PlanCard) => void;
    onDismiss: (card: PlanCard) => void;
}

const KeyForm: React.FC<{ onSave: (k: string) => void; canEncrypt: boolean }> = ({ onSave, canEncrypt }) => {
    const [key, setKey] = useState("");
    return (
        <form
            className="flex flex-col gap-2"
            onSubmit={(e) => { e.preventDefault(); if (key.trim()) onSave(key.trim()); }}
        >
            <p className="text-xs text-fg-secondary leading-relaxed">
                The assistant uses the OpenAI API (billed per use; a ChatGPT subscription does not include it).
                {canEncrypt ? " The key is stored encrypted on this computer and never shown again." : " This system cannot encrypt the key, so it will not be stored."}
            </p>
            <div className="flex gap-2">
                <input
                    type="password"
                    aria-label="API key"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="sk-…"
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1 min-w-0 h-8 px-2 bg-surface-3 border border-border text-fg text-[13px] placeholder:text-fg-disabled focus:outline-none focus:border-border-strong"
                />
                <button
                    type="submit"
                    disabled={!key.trim() || !canEncrypt}
                    className="h-8 px-2.5 flex items-center gap-1.5 text-xs font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100 ease-taller"
                >
                    <MdKey className="text-sm" />
                    Save
                </button>
            </div>
        </form>
    );
};

const Swatch: React.FC<{ hex: string; label: string; proposed: boolean; recipe?: string }> = ({ hex, label, proposed, recipe }) => (
    <span
        className="flex items-center gap-1.5"
        data-role="plan-swatch"
        title={`${label}: ${hex}${recipe ? ` — Taller mixture: ${recipe}` : proposed ? " (proposed from words — check it)" : ""}`}
    >
        <span
            className={`w-4 h-4 rounded-full shrink-0 ${proposed ? "outline outline-1 outline-dashed outline-offset-2 outline-fg-secondary" : ""}`}
            style={{ backgroundColor: hex }}
        />
        <span className="font-mono text-[10px] text-fg-secondary">{hex.toUpperCase()}</span>
    </span>
);

const ActionCard: React.FC<{
    card: PlanCard;
    selectedAreas: number;
    hasActiveLayer: boolean;
    layerTarget?: string | null;
    // Receives the action as shown -- with Taller colours if chosen.
    onApply: (action: PlanAction) => void;
    onFind: () => void;
    onDismiss: () => void;
}> = ({ card, selectedAreas, hasActiveLayer, layerTarget, onApply, onFind, onDismiss }) => {
    // Colours the model proposed from words can be swapped, as a set, for
    // the nearest mixtures of the Taller's five tubes (tallerPalette.ts).
    // The expert's own hex values stay as typed either way.
    const canTaller = hasProposedColour(card.action);
    const [useTaller, setUseTaller] = useState(false);
    const a = canTaller && useTaller ? snapActionToTaller(card.action) : card.action;
    const colors = actionColors(a);
    const needsLayer = a.tipo === "ajuste";
    const paintable = isPaintable(a);
    const onLayer = !needsLayer && selectedAreas === 0 && !!layerTarget;
    const ready = paintable && (needsLayer ? hasActiveLayer : selectedAreas > 0 || onLayer);
    const scope = onLayer ? `layer "${layerTarget}"` : a.areas.length ? `areas ${a.areas.join(", ")}` : selectedAreas > 1 ? `all ${selectedAreas} areas` : "the selection";
    const why = !paintable
        ? a.tipo === "agrupar" ? "Say which colour these share." : ""
        : needsLayer ? (hasActiveLayer ? "" : "Select the layer to adjust.")
        : selectedAreas || onLayer ? "" : "Select an area first, or pick a layer.";
    const done = card.state !== "open";
    return (
        <div data-role="plan-card" className={`flex flex-col gap-2 py-2 ${done ? "opacity-50" : ""}`}>
            <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] text-fg">
                    <span className="font-medium">{card.study ? "Colour option" : ACTION_LABEL[a.tipo]}</span>
                    {a.alvos.length > 0 && <span className="text-fg-secondary"> · {a.alvos.join(", ")}</span>}
                </span>
                {!done && (
                    <button
                        type="button"
                        onClick={onDismiss}
                        title="Dismiss this action"
                        className="w-5 h-5 flex items-center justify-center text-fg-secondary hover:text-fg shrink-0"
                    >
                        <MdClose className="text-sm" />
                    </button>
                )}
            </div>
            {colors.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                    {colors.map(({ label, color }) => (
                        <Swatch
                            key={label}
                            hex={color.hex}
                            label={label}
                            proposed={color.origem === "proposta"}
                            recipe={useTaller && color.origem === "proposta" ? nearestTaller(color.hex).recipe : undefined}
                        />
                    ))}
                </div>
            )}
            {canTaller && !done && (
                <div className="flex items-center gap-2" role="group" aria-label="Colour source">
                    {([false, true] as const).map((t) => (
                        <button
                            key={String(t)}
                            type="button"
                            aria-pressed={useTaller === t}
                            onClick={() => setUseTaller(t)}
                            title={t
                                ? "The nearest mixtures of the Taller's five tubes: white, black, red sienna, ultramarine, yellow ochre (Morassi 2004)"
                                : "The colours as the assistant proposed them from your words"}
                            className={`h-6 px-1 font-label text-[10px] font-semibold uppercase tracking-wide border-b-2 transition-colors duration-150 ease-taller
                                ${useTaller === t ? "text-fg border-b-sun" : "text-fg-secondary border-b-transparent hover:text-fg"}`}
                        >
                            {t ? "Taller" : "Proposed"}
                        </button>
                    ))}
                </div>
            )}
            {useTaller && canTaller && !done && (
                <p className="text-[11px] text-fg-secondary leading-snug" data-role="taller-recipes">
                    {colors.filter(({ color }) => color.origem === "proposta")
                        .map(({ label, color }) => `${label}: ${nearestTaller(color.hex).recipe}`).join(" · ")}
                </p>
            )}
            {a.tipo === "degrade" && a.direcao && <p className="text-xs text-fg-secondary">{a.direcao}</p>}
            {a.tipo === "ajuste" && a.ajuste && (
                <p className="text-xs text-fg-secondary">{a.ajuste}{a.fatia ? ` (${a.fatia})` : ""}</p>
            )}
            {card.state === "applied" && (
                <p className="text-xs text-fg-secondary flex items-center gap-1"><MdCheck /> Applied</p>
            )}
            {!done && a.tipo !== "pergunta" && (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onApply(a)}
                        disabled={!ready}
                        title={ready ? (needsLayer ? "Adjust the active layer" : `Paint ${scope}`) : why}
                        className="h-7 px-2.5 text-xs font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100 ease-taller"
                    >
                        {needsLayer ? "Apply to layer" : `Apply to ${scope}`}
                    </button>
                    {a.nome_detector && (
                        <button
                            type="button"
                            onClick={onFind}
                            title={`Find "${a.nome_detector}" in the painting (Auto Segment › By names)`}
                            className="h-7 px-2 flex items-center gap-1 text-xs text-fg-secondary hover:text-fg"
                        >
                            <MdSearch className="text-sm" />
                            Find
                        </button>
                    )}
                </div>
            )}
            {!done && why && <p className="text-[11px] text-fg-secondary">{why}</p>}
        </div>
    );
};

// The one button that spends money, under the conversation while the last
// word is a local reply. It sends the expert's own messages since the last
// request -- never a rewrite (T4b) -- plus the photo with the areas numbered.
const SendBar: React.FC<{
    pending: number;
    busy: boolean;
    canSend: boolean;
    selectedAreas: number;
    layerTarget?: string | null;
    keyForm: React.ReactNode;
    onSend: () => void;
}> = ({ pending, busy, canSend, selectedAreas, layerTarget, keyForm, onSend }) => (
    <div className="flex flex-col gap-1.5 pl-2 border-l-2 border-border" data-role="send-to-gpt">
        {canSend ? (
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-fg-secondary leading-snug">
                    Your {pending === 1 ? "message" : `${pending} messages`}
                    {selectedAreas ? ` + the photo with ${selectedAreas === 1 ? "the area" : `${selectedAreas} areas`} numbered`
                        : layerTarget ? ` + the photo with layer "${layerTarget}" outlined` : ""} · about US$ 0.02
                </span>
                <button
                    type="button"
                    onClick={onSend}
                    disabled={busy}
                    className="h-7 px-2.5 shrink-0 flex items-center gap-1.5 text-xs font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100 ease-taller"
                >
                    <MdSend className="text-sm" />
                    Send to GPT
                </button>
            </div>
        ) : (
            <>
                <span className="text-[11px] text-fg-secondary">To turn this into a plan, GPT needs an API key.</span>
                {keyForm}
            </>
        )}
    </div>
);

const Sources: React.FC<{ sources: AiSource[] }> = ({ sources }) => (
    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1" data-role="ai-sources">
        {sources.map((s) => (
            <span key={s.id} title={s.claim} className="text-[11px] text-fg-secondary underline decoration-dotted underline-offset-2 cursor-help">
                [{s.id}] {s.label}
            </span>
        ))}
    </div>
);

const AiSection: React.FC<AiSectionProps> = ({
    status, local, turns, busy, error, selectedAreas, hasActiveLayer, layerTarget,
    onSaveKey, onClearKey, onSend, onSendToGpt, onApply, onFind, onDismiss,
}) => {
    const [text, setText] = useState("");
    // The newest message stays in view, as in any chat.
    const scrollRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [turns.length, busy]);
    if (!status) return <p className="text-xs text-fg-secondary">…</p>;
    const localOn = !!local?.available;
    const canGpt = status.hasKey || status.replay;
    if (!canGpt && !localOn) return <KeyForm onSave={onSaveKey} canEncrypt={status.canEncrypt} />;
    const last = turns[turns.length - 1];
    const pending = pendingForGpt(turns).filter((t) => t.message.role === "user").length;
    const offerGpt = localOn && !!last && last.message.from === "local" && pending > 0;

    const send = () => {
        const t = text.trim();
        if (!t || busy) return;
        onSend(t);
        setText("");
    };

    return (
        <div className="flex flex-col gap-3 h-full min-h-0">
            <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 -mr-2 pr-2" aria-live="polite" data-role="ai-conversation">
                {turns.length === 0 && (
                    <p className="text-xs text-fg-secondary leading-relaxed">
                        Select an area on the painting with any tool, or pick a layer, then say what colours it is. In Auto Segment, Ctrl+click adds more areas; each gets a number.
                        {localOn ? " The conversation runs on this computer for free; only Send to GPT costs." : ""}
                    </p>
                )}
                    {turns.map((turn, i) => (
                        <div key={i} className="flex flex-col">
                            <p className={`text-[13px] leading-relaxed ${turn.message.role === "user" ? "text-fg" : "text-fg-secondary"}`}>
                                {turn.message.role === "user"
                                    ? <span className="section-label mr-1.5">{turn.sentToGpt ? "To GPT" : "You"}</span>
                                    : null}
                                {turn.message.text}
                            </p>
                            {turn.sources && turn.sources.length > 0 && <Sources sources={turn.sources} />}
                            {turn.cards.length > 0 && (
                                <div className="flex flex-col divide-y divide-border-subtle">
                                    {turn.cards.map((card) => (
                                        <ActionCard
                                            key={card.id}
                                            card={card}
                                            selectedAreas={selectedAreas}
                                            hasActiveLayer={hasActiveLayer}
                                            layerTarget={layerTarget}
                                            onApply={(action) => onApply({ ...card, action })}
                                            onFind={() => onFind(card)}
                                            onDismiss={() => onDismiss(card)}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
            </div>
            {offerGpt && onSendToGpt && (
                <SendBar
                    pending={pending}
                    busy={busy}
                    canSend={canGpt}
                    selectedAreas={selectedAreas}
                    layerTarget={layerTarget}
                    keyForm={<KeyForm onSave={onSaveKey} canEncrypt={status.canEncrypt} />}
                    onSend={onSendToGpt}
                />
            )}
            {error && <p className="text-xs text-danger">{error}</p>}
            <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <textarea
                    aria-label="Message to the colour assistant"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                    rows={2}
                    placeholder={selectedAreas
                        ? `About the ${selectedAreas === 1 ? "selected area" : `${selectedAreas} selected areas`}: e.g. "shadows #3B2418, light ochre"`
                        : layerTarget ? `About layer "${layerTarget}": e.g. "warmer, closer to red sienna"`
                        : "Select an area (any tool) or a layer, then describe its colours"}
                    className="w-full px-2 py-1.5 bg-surface-3 border border-border text-fg text-[13px] leading-snug placeholder:text-fg-disabled resize-none focus:outline-none focus:border-border-strong"
                />
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-fg-secondary flex items-center gap-2">
                        {localOn && <span title="Messages go to a free model on this computer; nothing is sent to GPT until you press Send to GPT.">Local · {local!.model}</span>}
                        {status.replay ? "Recorded answers (test mode)" : status.keyFromEnv ? "Key from environment" : status.hasKey ? (
                            <button type="button" onClick={onClearKey} className="hover:text-fg underline-offset-2 hover:underline">
                                Remove API key
                            </button>
                        ) : null}
                    </span>
                    <button
                        type="submit"
                        disabled={busy || !text.trim()}
                        className="h-7 px-2.5 flex items-center gap-1.5 text-xs font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 disabled:opacity-40 disabled:pointer-events-none transition-colors duration-100 ease-taller"
                    >
                        <MdSend className="text-sm" />
                        {busy ? "Thinking…" : "Send"}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default AiSection;
