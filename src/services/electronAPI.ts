// src/services/electronAPI.ts
// Tiny wrapper with runtime guards. Falls back to throwing clear errors if not in Electron.

export const openImageDialog = (): Promise<{ src: string; name: string } | null> => {
    if (!window.electronAPI?.openImageDialog) {
        throw new Error("electronAPI.openImageDialog não disponível (preload não carregou?)");
    }
    return window.electronAPI.openImageDialog();
};

// The base image is written to disk once, in the main process, and referenced
// by token afterwards — see preload.cjs. Call this when the image changes,
// passing the previous token so its temp file is cleaned up.
export const registerImage = (imgDataUrl: string, previousId?: string | null): Promise<string> => {
    if (!window.electronAPI?.registerImage) {
        throw new Error("electronAPI.registerImage não disponível (preload não carregou?)");
    }
    return window.electronAPI.registerImage(imgDataUrl, previousId ?? null);
};

export const releaseImage = (imageId: string): Promise<boolean> => {
    if (!window.electronAPI?.releaseImage) return Promise.resolve(false);
    return window.electronAPI.releaseImage(imageId);
};

// method: "higra" (real hierarchical-graph backend, docs/roadmap.md Fase C —
// replaces the old Sobel+watershed placeholder) or "sam" (Meta SAM2 via
// transformers). Same marker format either way.
export const runSegmentation = (imageId: string, markerDataUrl: string, method: "higra" | "sam"): Promise<string> => {
    if (!window.electronAPI?.runSegmentation) {
        throw new Error("electronAPI.runSegmentation não disponível (preload não carregou?)");
    }
    return window.electronAPI.runSegmentation(imageId, markerDataUrl, method);
};

// SAM-only: returns SAM's full ranked candidate set instead of collapsing to
// one mask (see sam_segment_cli.segment_seeded_multi's docstring for why —
// the top-ranked mask is sometimes the wrong one of several plausible reads
// of an ambiguous click, and this makes recovering from that a keypress
// instead of more correction strokes). `overlay` packs up to 3 boolean masks
// into one PNG's R/G/B channels (see decodeMultiMask in utils/imageIO.ts);
// `scores` is SAM's own predicted IoU per candidate, same order.
//
// `choice` is the index of the candidate the user kept from the PREVIOUS
// answer: the worker hands that mask back to SAM with the new strokes, so a
// correction refines the selection instead of starting it over.
export const runSegmentationMulti = (
    imageId: string,
    markerDataUrl: string,
    choice = 0
): Promise<{ overlay: string; scores: number[] }> => {
    if (!window.electronAPI?.runSegmentationMulti) {
        throw new Error("electronAPI.runSegmentationMulti não disponível (preload não carregou?)");
    }
    return window.electronAPI.runSegmentationMulti(imageId, markerDataUrl, choice);
};

// Loads the SAM2 model and encodes the image ahead of the first click — the
// model load alone is ~20 s, and before this it was paid on the first click,
// with nothing on screen saying why the selection was not coming back.
export const warmSam = (imageId: string): Promise<boolean> => {
    if (!window.electronAPI?.warmSam) return Promise.resolve(false);
    return window.electronAPI.warmSam(imageId);
};

// Higra's persistent worker, prepared as soon as a painting opens: it decodes
// the image, finds its drawn lines and builds its graph once, so the first
// Select stroke does not pay for them. Resolves to those drawn lines as a
// mask PNG data URL (null when line detection is off or the worker is
// disabled) — see RecolorFrame's line hint.
export const warmHigra = (imageId: string): Promise<string | null> => {
    if (!window.electronAPI?.warmHigra) return Promise.resolve(null);
    return window.electronAPI.warmHigra(imageId);
};

// Auto Segment tool: cuts Higra's watershed hierarchy at `numRegions`, no
// markers needed — this is the "hierarchy level slider" (docs/roadmap.md
// Fase C item 12). Returns the boundary overlay to draw plus the packed label
// map that turns a click into a selection locally.
export const runHierarchySegmentation = (
    imageId: string,
    numRegions: number
): Promise<{ overlay: string; labels: string }> => {
    if (!window.electronAPI?.runHierarchySegmentation) {
        throw new Error("electronAPI.runHierarchySegmentation não disponível (preload não carregou?)");
    }
    return window.electronAPI.runHierarchySegmentation(imageId, numRegions);
};

// Auto Segment, "By names" mode: the names a person typed become pieces
// (Grounding DINO finds a box per name, SAM2 cuts each box — src/backend/
// names_worker.py). Same { overlay, labels } as the hierarchy cut, so hover,
// click and Create layer need nothing new; `found` says how many pieces each
// name produced, so names that matched nothing can be reported.
export const runNamesSegmentation = (
    imageId: string,
    names: string[]
): Promise<{ overlay: string; labels: string; pieces: number; found: Record<string, number> }> => {
    if (!window.electronAPI?.runNamesSegmentation) {
        throw new Error("electronAPI.runNamesSegmentation não disponível (preload não carregou?)");
    }
    return window.electronAPI.runNamesSegmentation(imageId, names);
};

// .jotg project persistence (docs/roadmap.md Fase B) — Electron-only, same
// as runSegmentation above: there's no meaningful browser fallback for
// "save to a location the user picks" or "read an arbitrary local file
// by path" outside Electron's native dialogs/fs.
// Writes the flattened result to a real image file the user picks. Falls back
// to a browser download outside Electron so the feature isn't dead in `vite`
// alone — the sandboxed artifact/browser path can't show a native dialog, but
// it can hand the file over.
export const exportImage = async (dataUrl: string, suggestedName: string): Promise<{ path: string } | null> => {
    if (window.electronAPI?.exportImage) {
        return window.electronAPI.exportImage(dataUrl, suggestedName);
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = suggestedName;
    a.click();
    return { path: suggestedName };
};

export const saveProject = (bytes: Uint8Array, suggestedName: string): Promise<{ path: string } | null> => {
    if (!window.electronAPI?.saveProject) {
        throw new Error("electronAPI.saveProject não disponível (rodando fora do Electron?)");
    }
    return window.electronAPI.saveProject(bytes, suggestedName);
};

export const openProjectDialog = (): Promise<{ path: string; bytes: Uint8Array } | null> => {
    if (!window.electronAPI?.openProjectDialog) {
        throw new Error("electronAPI.openProjectDialog não disponível (rodando fora do Electron?)");
    }
    return window.electronAPI.openProjectDialog();
};

export const openProjectPath = (path: string): Promise<{ bytes: Uint8Array } | null> => {
    if (!window.electronAPI?.openProjectPath) {
        throw new Error("electronAPI.openProjectPath não disponível (rodando fora do Electron?)");
    }
    return window.electronAPI.openProjectPath(path);
};

// Custom titlebar (WindowControls.tsx) — no-ops outside Electron (e.g. the
// component previews fine in a plain browser tab, it just can't minimize a
// tab) rather than throwing, since these aren't essential app functionality.
export const minimizeWindow = (): void => { window.electronAPI?.minimizeWindow(); };
export const toggleMaximizeWindow = (): void => { window.electronAPI?.toggleMaximizeWindow(); };
export const closeWindow = (): void => { window.electronAPI?.closeWindow(); };
export const isWindowMaximized = (): Promise<boolean> =>
    window.electronAPI?.isWindowMaximized() ?? Promise.resolve(false);
export const onWindowMaximizedChanged = (callback: (isMaximized: boolean) => void): (() => void) =>
    window.electronAPI?.onWindowMaximizedChanged(callback) ?? (() => {});
