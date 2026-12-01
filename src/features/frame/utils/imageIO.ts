// src/features/frame/utils/imageIO.ts
// <canvas>/Image-touching glue shared by RecolorFrame (decoding a committed
// selection into a Layer) and the .jotg save/load flow in App.tsx (encoding
// a Layer's mask for storage, building a thumbnail, reading an image's
// natural size before a project has been opened in a frame). Same boundary
// as the rest of this codebase's canvas code: not unit tested (jsdom has no
// real 2D canvas), verified manually via `npm run dev` — see
// docs/findings.md. services/jotgFormat.ts stays pure/testable by only ever
// dealing with the data URLs these functions produce, never touching
// <canvas> itself.

import { meanDeltaE } from "./deltaE";

export function alphaMaskToDataUrl(mask: Uint8ClampedArray, width: number, height: number): string {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d")!;
    const im = ctx.createImageData(width, height);
    for (let i = 0; i < mask.length; i++) {
        im.data[i * 4 + 3] = mask[i]; // RGB unused — only alpha carries data
    }
    ctx.putImageData(im, 0, 0);
    return c.toDataURL("image/png");
}

export async function dataUrlToAlphaMask(dataUrl: string, width: number, height: number): Promise<Uint8ClampedArray> {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const alpha = new Uint8ClampedArray(width * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    return alpha;
}

// Converts any fetchable URL (a bundled asset URL from a Vite `import`, in
// practice) into a data URL — the format the rest of the app standardizes
// on for `imageData.src` (see registerImage in services/electronAPI.ts).
// Same Blob→FileReader conversion App.tsx's browser-file-input fallback
// already does for a user-picked File, just sourced from a fetch() instead.
export async function urlToDataUrl(url: string): Promise<string> {
    const blob = await (await fetch(url)).blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

export async function getImageNaturalSize(src: string): Promise<{ width: number; height: number }> {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
}

// Compares the current recolored result against a user-loaded reference
// photo (RightSidebar ReferenceSection) — real ΔE2000 (utils/deltaE.ts),
// averaged over every pixel. Requires the reference to be pixel-aligned
// (same dimensions as the composite); if it isn't, callers should show that
// as a mismatch rather than a number that quietly compares stretched pixels.
export async function compareToReference(
    compositeDataUrl: string,
    referenceDataUrl: string
): Promise<{ deltaE: number } | { mismatch: true; compositeSize: { width: number; height: number }; referenceSize: { width: number; height: number } }> {
    const [composite, reference] = await Promise.all([
        getImageNaturalSize(compositeDataUrl),
        getImageNaturalSize(referenceDataUrl),
    ]);
    if (composite.width !== reference.width || composite.height !== reference.height) {
        return { mismatch: true, compositeSize: composite, referenceSize: reference };
    }

    const { width, height } = composite;
    const decode = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, width, height).data;
    };
    const [compositePixels, referencePixels] = await Promise.all([decode(compositeDataUrl), decode(referenceDataUrl)]);

    const allMask = new Uint8ClampedArray(width * height).fill(1);
    const deltaE = meanDeltaE(compositePixels, referencePixels, allMask) ?? 0;
    return { deltaE };
}

// Downscaled preview for the Recent Projects list (Placeholder.tsx) — never
// upscales (a small source image stays its own size rather than blurring up
// to maxSize).
export async function makeThumbnail(dataUrl: string, maxSize: number): Promise<string> {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/png");
}
