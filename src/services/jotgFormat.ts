// src/services/jotgFormat.ts
// Packs/unpacks the .jotg project bundle (docs/roadmap.md Fase B) — a zip
// named after Joaquín Torres-García containing manifest.json, the base
// image, one PNG mask per layer + their metadata, a thumbnail for the
// Recent Projects list, and (forward-looking, minimal today) palette/
// provenance JSON for research reproducibility.
//
// Deliberately doesn't touch <canvas>/Image — mask/image pixels arrive here
// already encoded as PNG data URLs (see utils/imageIO.ts for that half, and
// App.tsx for where the two are wired together), so this module stays pure
// enough to unit test under vitest+jsdom without a real canvas.

import JSZip from "jszip";

export const JOTG_SCHEMA_VERSION = 1;

export interface JotgLayerInput {
    id: string;
    name: string;
    color: string;
    intensity: number;
    visible: boolean;
    maskDataUrl: string; // PNG data URL; alpha channel = the layer's maskAlpha
    // Which recolor engine (utils/recolor.ts) — optional so a project saved
    // before this field existed still parses; App.tsx defaults it to
    // "hueShift" on load, same as a freshly created layer.
    method?: "hueShift" | "valueRamp";
    rampLowlight?: string;
    rampHighlight?: string;
    // Optional gradient (see Layer in types/app.ts); absent in older files.
    gradientTo?: { lowlight: string; main: string; highlight: string };
    gradientDirection?: "down" | "up" | "right" | "left" | "down-right" | "down-left" | "up-right" | "up-left";
}

export interface JotgBuildInput {
    title: string;
    author: string;
    imageWidth: number;
    imageHeight: number;
    imageDataUrl: string;
    thumbnailDataUrl: string;
    layers: JotgLayerInput[];
    palette: string[];
}

export interface JotgParsedProject {
    schemaVersion: number;
    title: string;
    author: string;
    createdAt: string;
    imageWidth: number;
    imageHeight: number;
    imageDataUrl: string;
    thumbnailDataUrl: string;
    layers: JotgLayerInput[];
    palette: string[];
}

function dataUrlToBase64(dataUrl: string): string {
    const match = /^data:[^;]+;base64,(.*)$/.exec(dataUrl);
    if (!match) throw new Error("Expected a base64 data: URL");
    return match[1];
}

function base64ToDataUrl(base64: string, mime: string): string {
    return `data:${mime};base64,${base64}`;
}

function layerMaskFile(id: string): string {
    return `layers/${id}.png`;
}

export async function buildJotgBytes(input: JotgBuildInput): Promise<Uint8Array> {
    const zip = new JSZip();

    const manifest = {
        schemaVersion: JOTG_SCHEMA_VERSION,
        title: input.title,
        author: input.author,
        createdAt: new Date().toISOString(),
        imageWidth: input.imageWidth,
        imageHeight: input.imageHeight,
    };
    zip.file("manifest.json", JSON.stringify(manifest, null, 2));

    zip.file("image.png", dataUrlToBase64(input.imageDataUrl), { base64: true });
    zip.file("thumbnail.png", dataUrlToBase64(input.thumbnailDataUrl), { base64: true });

    const layersMeta = input.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        color: layer.color,
        intensity: layer.intensity,
        visible: layer.visible,
        method: layer.method,
        rampLowlight: layer.rampLowlight,
        rampHighlight: layer.rampHighlight,
        gradientTo: layer.gradientTo,
        gradientDirection: layer.gradientDirection,
        maskFile: layerMaskFile(layer.id),
    }));
    zip.file("layers.json", JSON.stringify(layersMeta, null, 2));
    for (const layer of input.layers) {
        zip.file(layerMaskFile(layer.id), dataUrlToBase64(layer.maskDataUrl), { base64: true });
    }

    zip.file("palette.json", JSON.stringify(input.palette, null, 2));

    // Minimal today (just the method name) — grows into real parameters/
    // algorithm version once Fase C adds a second segmentation backend to
    // tell apart (docs/roadmap.md, diferenciador-âncora 1).
    zip.file("provenance.json", JSON.stringify({ segmentationMethod: "watershed" }, null, 2));

    return zip.generateAsync({ type: "uint8array" });
}

export async function parseJotgBytes(bytes: Uint8Array): Promise<JotgParsedProject> {
    const zip = await JSZip.loadAsync(bytes);

    const manifestFile = zip.file("manifest.json");
    if (!manifestFile) throw new Error("Arquivo .jotg inválido: manifest.json ausente");
    const manifest = JSON.parse(await manifestFile.async("string"));

    const imageFile = zip.file("image.png");
    if (!imageFile) throw new Error("Arquivo .jotg inválido: image.png ausente");
    const imageDataUrl = base64ToDataUrl(await imageFile.async("base64"), "image/png");

    const thumbFile = zip.file("thumbnail.png");
    const thumbnailDataUrl = thumbFile
        ? base64ToDataUrl(await thumbFile.async("base64"), "image/png")
        : imageDataUrl;

    const layersMetaFile = zip.file("layers.json");
    const layersMeta: Array<Omit<JotgLayerInput, "maskDataUrl"> & { maskFile: string }> = layersMetaFile
        ? JSON.parse(await layersMetaFile.async("string"))
        : [];

    const layers: JotgLayerInput[] = [];
    for (const meta of layersMeta) {
        const maskFile = zip.file(meta.maskFile);
        if (!maskFile) continue; // corrupted/partial archive — skip rather than fail the whole load
        layers.push({
            id: meta.id,
            name: meta.name,
            color: meta.color,
            intensity: meta.intensity,
            visible: meta.visible,
            method: meta.method,
            rampLowlight: meta.rampLowlight,
            rampHighlight: meta.rampHighlight,
            gradientTo: meta.gradientTo,
            gradientDirection: meta.gradientDirection,
            maskDataUrl: base64ToDataUrl(await maskFile.async("base64"), "image/png"),
        });
    }

    const paletteFile = zip.file("palette.json");
    const palette: string[] = paletteFile ? JSON.parse(await paletteFile.async("string")) : [];

    return {
        schemaVersion: manifest.schemaVersion ?? 1,
        title: manifest.title ?? "Untitled",
        author: manifest.author ?? "",
        createdAt: manifest.createdAt ?? "",
        imageWidth: manifest.imageWidth ?? 0,
        imageHeight: manifest.imageHeight ?? 0,
        imageDataUrl,
        thumbnailDataUrl,
        layers,
        palette,
    };
}

// Windows/macOS/Linux all reject at least this punctuation set in
// filenames — strip it rather than letting the save dialog surface a
// cryptic OS error.
export function suggestedJotgFileName(title: string): string {
    const cleaned = title.trim().replace(/[<>:"/\\|?*]/g, "_");
    return `${cleaned || "project"}.jotg`;
}
