// src/features/ai/turns.ts
// The assistant's conversation, as the inspector keeps it per tab.

import type { PlanAction } from "./plan";
import type { AiMessage, AiSource } from "@/services/ai";

export interface PlanCard {
    id: string;
    action: PlanAction;
    state: "open" | "applied" | "dismissed";
    // An option from the local model's colour study (free), not a GPT plan.
    study?: boolean;
}

export interface AiTurn {
    message: AiMessage;
    cards: PlanCard[];
    costUsd?: number;
    // Local-model replies (Ollama): the Taller rules the reply cited.
    sources?: AiSource[];
    // The marker left when the expert pressed "Send to GPT": what went.
    sentToGpt?: boolean;
}

// What "Send to GPT" sends: the expert's messages since the last send, with
// the local model's replies in between (marked, so GPT reads them as context).
// Never a rewrite -- T4b (docs/TCC/experimentos/local_para_gpt.cjs) measured
// the local model's rewrites losing half the intents.
export function pendingForGpt(turns: AiTurn[]): AiTurn[] {
    let start = 0;
    turns.forEach((t, i) => { if (t.sentToGpt) start = i + 1; });
    return turns.slice(start).filter((t) => !t.sentToGpt && (t.message.role === "user" || t.message.from === "local"));
}
