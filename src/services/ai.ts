// src/services/ai.ts
// The renderer's side of the AI colour assistant. The key and the model call
// live in the main process (ai-main.cjs); from here there is only "is there a
// key", "store this key", "forget it", "plan this" (GPT) and "talk about
// this" (the free local model).

import type { Plan } from "@/features/ai/plan";

export interface AiKeyStatus {
    hasKey: boolean;
    canEncrypt: boolean;
    // Recorded answers instead of the network (TALLER_AI_REPLAY) — tests.
    replay: boolean;
    // The key comes from OPENAI_API_KEY, not from the app (nothing to remove).
    keyFromEnv?: boolean;
}

export interface AiMessage {
    role: "user" | "assistant";
    text: string;
    // A reply from the local model; GPT reads it as context, not as the request.
    from?: "local";
}

export interface AiRequest {
    messages: AiMessage[];
    context: {
        imageName?: string;
        layers: string[];
        areas: { n: number; description: string }[];
    };
    // JPEG data URL of the grey painting with the selected areas outlined and
    // numbered (features/ai/markedImage.ts). Only sent to GPT, on "Send to GPT".
    image?: string;
}

export type AiPlanResult = Plan & { model: string; costUsd: number };

// The free local model (Ollama) that talks colour with the expert before
// anything is sent to GPT.
export interface AiLocalStatus {
    available: boolean;
    model: string;
}

// A rule from the Taller rule base the local model cited (ai-main.cjs reads
// docs/TCC/fontes/regras_pictoricas.json).
export interface AiSource {
    id: string;
    label: string;   // "Morassi 2004, p. 107"
    claim: string;
}

// The local model only talks; it never rewrites the expert's request (T4b:
// its rewrites lost half the intents). "Send to GPT" sends the expert's own
// messages.
export interface AiChatResult {
    reply: string;
    // A small colour study: 1-3 options for what the expert described.
    // `typed` = the expert wrote this exact hex.
    colours: { name: string; hex: string; typed: boolean }[];
    sources: AiSource[];
    model: string;
}

function api() {
    const a = window.electronAPI;
    if (!a?.aiPlan) throw new Error("The AI assistant needs the desktop app (Electron).");
    return a;
}

export const aiAvailable = (): boolean => !!window.electronAPI?.aiPlan;
export const aiKeyStatus = (): Promise<AiKeyStatus> => api().aiKeyStatus();
export const aiSetKey = (key: string): Promise<boolean> => api().aiSetKey(key);
export const aiClearKey = (): Promise<boolean> => api().aiClearKey();
export const aiPlan = (request: AiRequest): Promise<AiPlanResult> => api().aiPlan(request);
export const aiLocalStatus = (): Promise<AiLocalStatus> => api().aiLocalStatus();
export const aiChat = (request: AiRequest): Promise<AiChatResult> => api().aiChat(request);
