// src/features/frame/utils/containedRect.ts
// Pure geometry: replicates CSS `object-fit: contain` scaling/centering math,
// plus explicit-scale variants for zoom. Single source of truth for "where
// does the image live inside its container" — the base <img>, the
// segmentation overlay <img>, and the selection <canvas> all need the exact
// same answer to that question, or they visibly drift apart whenever the
// image's aspect ratio doesn't match the container's (which is virtually
// always true for arbitrary user images).

export interface ContainedRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

function centeredRect(containerWidth: number, containerHeight: number, width: number, height: number): ContainedRect {
    return {
        x: (containerWidth - width) / 2,
        y: (containerHeight - height) / 2,
        width,
        height,
    };
}

// The scale factor `object-fit: contain` would use — exposed on its own so
// "Fit" zoom (§24 of the design doc) can read it as a plain number/percent.
export function getContainScale(
    containerWidth: number,
    containerHeight: number,
    naturalWidth: number,
    naturalHeight: number
): number {
    if (containerWidth <= 0 || containerHeight <= 0 || naturalWidth <= 0 || naturalHeight <= 0) {
        return 0;
    }
    return Math.min(containerWidth / naturalWidth, containerHeight / naturalHeight);
}

export function getContainedRect(
    containerWidth: number,
    containerHeight: number,
    naturalWidth: number,
    naturalHeight: number
): ContainedRect {
    const scale = getContainScale(containerWidth, containerHeight, naturalWidth, naturalHeight);
    if (scale <= 0) return { x: 0, y: 0, width: 0, height: 0 };
    return centeredRect(containerWidth, containerHeight, naturalWidth * scale, naturalHeight * scale);
}

// Same idea, but at an explicit user-controlled scale instead of the
// "contain" scale — this is what zoom (Fit vs 100% vs arbitrary %) uses.
export function getScaledRect(
    containerWidth: number,
    containerHeight: number,
    naturalWidth: number,
    naturalHeight: number,
    scale: number
): ContainedRect {
    if (containerWidth <= 0 || containerHeight <= 0 || naturalWidth <= 0 || naturalHeight <= 0 || scale <= 0) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }
    return centeredRect(containerWidth, containerHeight, naturalWidth * scale, naturalHeight * scale);
}
