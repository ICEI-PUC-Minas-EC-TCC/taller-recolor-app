// src/features/sidebar/ImageSection.tsx
// What document is open. Was "PropertiesSection", one of four inspector
// tabs; it is now simply the first block of the contextual column, because
// "which file am I looking at" is never a thing the user should have to
// navigate to.

import React from "react";

interface ImageSectionProps {
    imageName?: string;
    width?: number;
    height?: number;
}

const ImageSection: React.FC<ImageSectionProps> = ({ imageName, width, height }) => (
    <div className="flex flex-col gap-0.5">
        <div className="text-[13px] text-fg truncate" title={imageName}>{imageName ?? "—"}</div>
        <div className="font-mono text-[11px] text-fg-secondary">
            {/* Dimensions come from the decoded image via RecolorFrame's
                onFrameState callback — the frame is still the only thing
                that decodes it, this just no longer keeps that to itself. */}
            {width && height ? `${width} × ${height}` : "—"}
            <span className="mx-1.5 text-fg-disabled">·</span>
            RGB
        </div>
    </div>
);

export default ImageSection;
