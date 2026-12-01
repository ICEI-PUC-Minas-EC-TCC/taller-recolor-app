// src/features/toolbar/icons.tsx
// Taller's own tool icons, for the two tools nothing off-the-shelf says
// well. Everything else in the rail (Brush/Eraser/Zoom/Pan) is a universal
// gesture and keeps its Material icon — inventing a house style for those
// would cost recognisability and buy nothing.
//
// Drawn on the same grammar as the rest of the interface: straight lines,
// right angles, no rounded corners, 1.6px strokes on a 24 grid, and a
// circle only where something is "matter" rather than chrome (the marker
// dot) — the same square/circle split the palette swatches use.

import React from "react";

export interface ToolIconProps {
    className?: string;
}

const BASE = {
    viewBox: "0 0 24 24",
    width: "1em",
    height: "1em",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "square" as const,
    "aria-hidden": true,
};

// Select: a registration frame with the marker you drop inside it. The old
// icon was a generic "highlight area" rectangle, which said nothing about
// this tool being marker-driven (drag = foreground, right-drag = background)
// rather than a plain rubber-band marquee.
export const IconSelect: React.FC<ToolIconProps> = ({ className }) => (
    <svg {...BASE} className={className}>
        {/* corner brackets, not a closed rectangle — the region's extent is
            what the algorithm decides, not what the user drew */}
        <path d="M4 8V4h4" />
        <path d="M16 4h4v4" />
        <path d="M20 16v4h-4" />
        <path d="M8 20H4v-4" />
        <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </svg>
);

// Auto Segment: an unequal partition of the frame — which is literally what
// a cut through the Higra hierarchy produces. The previous icon (triangle +
// square + circle, Material's "category") read as "assorted shapes" and
// carried no sense of regions or hierarchy at all. This one also happens to
// be the most Torres-García mark in the app: a divided plane.
export const IconAutoSegment: React.FC<ToolIconProps> = ({ className }) => (
    <svg {...BASE} className={className}>
        <rect x="3.5" y="3.5" width="17" height="17" />
        <path d="M15.5 3.5v10" />
        <path d="M3.5 13.5h17" />
        <path d="M9.5 13.5v7" />
    </svg>
);

// Lasso: an irregular closed loop (not a neat oval — this tool follows a
// real drawn edge, it doesn't assume one) with a single anchor point marked,
// same "circle = matter" convention as Select's marker dot — here the
// "matter" is the fastening point the algorithm actually latched onto.
export const IconLasso: React.FC<ToolIconProps> = ({ className }) => (
    <svg {...BASE} className={className}>
        <path d="M4.5 9.5 L8 4.5 L15 4.5 L19.5 8 L19.5 14 L16 19.5 L8.5 19.5 L4.5 15 Z" />
        <circle cx="15" cy="4.5" r="1.6" fill="currentColor" stroke="none" />
    </svg>
);
