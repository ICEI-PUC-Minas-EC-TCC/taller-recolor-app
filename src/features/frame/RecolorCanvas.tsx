// src/features/frame/RecolorCanvas.tsx
// Displays the base image and an optional overlay (PNG data URL), both
// explicitly positioned via `rect` (from getContainedRect) so they always
// stack pixel-for-pixel — no implicit CSS sizing (max-width/height,
// object-fit) that can silently diverge between the two <img> elements.

import React, { forwardRef } from "react";
import type { ContainedRect } from "./utils/containedRect";

interface Props {
    imageSrc: string;
    overlaySrc?: string;
    rect: ContainedRect;
    onLoad?: () => void;
}

const RecolorCanvas = forwardRef<HTMLImageElement, Props>(
    ({ imageSrc, overlaySrc, rect, onLoad }, ref) => (
        <div className="absolute inset-0 select-none">
            <img
                ref={ref}
                src={imageSrc}
                alt="Loaded"
                onLoad={onLoad}
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                className="absolute pointer-events-none"
                style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, maxWidth: "none", maxHeight: "none", userSelect: "none" }}
            />
            {overlaySrc && (
                <img
                    src={overlaySrc}
                    alt="Segmentation Overlay"
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    className="absolute pointer-events-none"
                    style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, maxWidth: "none", maxHeight: "none", userSelect: "none" }}
                />
            )}
        </div>
    )
);

export default RecolorCanvas;
