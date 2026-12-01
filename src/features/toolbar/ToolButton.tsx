import React from "react";
import type { ToolIconProps } from "./icons";

// react-icons' IconType and this repo's own icons (./icons.tsx) both satisfy
// this — the rail mixes the two, so it types against the smallest thing it
// actually needs.
export type ToolIcon = React.ComponentType<ToolIconProps>;

interface ToolButtonProps {
    icon: ToolIcon;
    label: string;
    shortcut?: string;
    active?: boolean;
    disabled?: boolean;
    onClick?: () => void;
}

// Tooltip appears ~450ms after hover/focus starts (design doc §8.4), shows
// the tool name and its keyboard shortcut on two lines. The label is only
// ever in the tooltip — the rail itself stays icon-only.
const ToolButton: React.FC<ToolButtonProps> = ({ icon: Icon, label, shortcut, active, disabled, onClick }) => (
    <div className="group/tool relative">
        <button
            type="button"
            aria-label={label}
            aria-pressed={!!active}
            aria-disabled={disabled}
            disabled={disabled}
            onClick={onClick}
            style={{ width: 44, height: 44 }}
            className={`relative flex items-center justify-center
            transition-colors duration-150 ease-taller select-none
            disabled:opacity-30 disabled:cursor-not-allowed
            ${active
                ? "bg-surface-3 text-fg"
                : "text-fg-secondary enabled:hover:bg-white/[0.05] enabled:hover:text-fg"}
            `}
        >
            {/* The active tool used to be a solid ochre tile with a black
                glyph — the single loudest thing on screen, competing with
                Export and with the selection on the canvas for the same
                colour. A 3px pigment edge plus a lifted surface says
                "current" just as unambiguously and costs almost no ink. */}
            {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-sun" />}
            <Icon className="text-[20px]" />
        </button>

        <div
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 z-40
            opacity-0 group-hover/tool:opacity-100 group-focus-within/tool:opacity-100
            transition-opacity duration-100 ease-taller delay-[400ms] duration-100 ease-taller
            whitespace-nowrap border border-border bg-surface-3 px-2 py-1 shadow-lg"
        >
            <div className="text-xs text-fg leading-tight">{label}</div>
            {shortcut && <div className="text-[10px] font-mono text-fg-secondary leading-tight">{shortcut}</div>}
            {disabled && <div className="text-[10px] text-warning leading-tight">Not available yet</div>}
        </div>
    </div>
);

export default ToolButton;

/*
    - Button used in the tool rail. Active = lifted surface + a 3px ochre
      edge (never a full ochre fill — see the "ochre budget" in index.css);
      disabled = dimmed, non-interactive, tooltip says so.
*/
