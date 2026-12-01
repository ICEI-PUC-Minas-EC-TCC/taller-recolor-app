import React from "react";
import { MdZoomIn, MdPanTool, MdBrush } from "react-icons/md";
import { FaEraser } from "react-icons/fa";
import ToolButton from "./ToolButton";
import { IconSelect, IconAutoSegment, IconLasso } from "./icons";
import type { ToolType } from "@/types/app";

interface LeftToolbarProps {
    tool: ToolType;
    setTool: (tool: ToolType) => void;
}

// Icon-only rail: 56px wide, 20px glyphs in a 44x44 hit area (the old 20px
// glyph in a 36x36 box left the icons floating in too much air and made the
// rail read as a generic Electron sidebar). Grouped by purpose with thin dividers
// rather than one flat list: Select (segmentation marker) on its own, then
// Brush/Eraser (paint directly onto a layer — "Marking" group, doc §8.4),
// then Auto Segment ("Analysis" group — drives the Higra hierarchy-level
// slider since Fase C, docs/roadmap.md), then Zoom/Pan as utilities at the
// bottom (§12.5). Labels live in the tooltip only.
const LeftToolbar: React.FC<LeftToolbarProps> = ({ tool, setTool }) => (
    <aside className="bg-surface border-r border-border flex flex-col items-center py-2 gap-0.5 shrink-0" style={{ width: 56 }}>
        <ToolButton
            icon={IconSelect}
            label="Select"
            shortcut="V"
            active={tool === "select"}
            onClick={() => setTool("select")}
        />
        <ToolButton
            icon={IconLasso}
            label="Magnetic Lasso"
            shortcut="L"
            active={tool === "lasso"}
            onClick={() => setTool("lasso")}
        />

        <div className="w-6 h-px bg-border-subtle my-2" />

        <ToolButton
            icon={MdBrush}
            label="Brush"
            shortcut="B"
            active={tool === "brush"}
            onClick={() => setTool("brush")}
        />
        <ToolButton
            icon={FaEraser}
            label="Eraser"
            shortcut="E"
            active={tool === "eraser"}
            onClick={() => setTool("eraser")}
        />

        <div className="w-6 h-px bg-border-subtle my-2" />

        <ToolButton
            icon={IconAutoSegment}
            label="Auto Segment"
            shortcut="M"
            active={tool === "autoSegment"}
            onClick={() => setTool("autoSegment")}
        />

        <div className="flex-1" />

        <ToolButton
            icon={MdZoomIn}
            label="Zoom"
            shortcut="Z"
            active={tool === "zoom"}
            onClick={() => setTool("zoom")}
        />
        <ToolButton
            icon={MdPanTool}
            label="Pan"
            shortcut="H"
            active={tool === "pan"}
            onClick={() => setTool("pan")}
        />
    </aside>
);

export default LeftToolbar;
