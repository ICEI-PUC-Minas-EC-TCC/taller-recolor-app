// src/types/global.d.ts
// Global ambient declaration so TS knows window.electronAPI's shape. Exposed
// by preload.cjs via contextBridge — see docs/architecture.md for the full
// main↔preload↔renderer flow.

export {};

declare global {
    interface Window {
        electronAPI?: {
            openImageDialog(): Promise<{ src: string; name: string } | null>;
            registerImage(imgDataUrl: string, previousId?: string | null): Promise<string>;
            releaseImage(imageId: string): Promise<boolean>;
            runSegmentation(imageId: string, markerDataUrl: string, method: "higra" | "sam"): Promise<string>;
            runSegmentationMulti(imageId: string, markerDataUrl: string, choice?: number): Promise<{ overlay: string; scores: number[] }>;
            warmSam(imageId: string): Promise<boolean>;
            warmHigra(imageId: string): Promise<string | null>;
            runHierarchySegmentation(imageId: string, numRegions: number): Promise<{ overlay: string; labels: string }>;
            runNamesSegmentation(imageId: string, names: string[]): Promise<{ overlay: string; labels: string; pieces: number; found: Record<string, number> }>;
            exportImage(dataUrl: string, suggestedName: string): Promise<{ path: string } | null>;
            saveProject(bytes: Uint8Array, suggestedName: string): Promise<{ path: string } | null>;
            openProjectDialog(): Promise<{ path: string; bytes: Uint8Array } | null>;
            openProjectPath(path: string): Promise<{ bytes: Uint8Array } | null>;
            minimizeWindow(): Promise<void>;
            toggleMaximizeWindow(): Promise<void>;
            closeWindow(): Promise<void>;
            isWindowMaximized(): Promise<boolean>;
            onWindowMaximizedChanged(callback: (isMaximized: boolean) => void): () => void;
            // AI colour assistant (ai-main.cjs) — see services/ai.ts.
            aiKeyStatus(): Promise<import("@/services/ai").AiKeyStatus>;
            aiSetKey(key: string): Promise<boolean>;
            aiClearKey(): Promise<boolean>;
            aiPlan(request: import("@/services/ai").AiRequest): Promise<import("@/services/ai").AiPlanResult>;
            aiLocalStatus(): Promise<import("@/services/ai").AiLocalStatus>;
            aiChat(request: import("@/services/ai").AiRequest): Promise<import("@/services/ai").AiChatResult>;
        };
    }
}
