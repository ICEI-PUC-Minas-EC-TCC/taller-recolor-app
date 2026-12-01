// src/features/topbar/WindowControls.tsx
// Custom minimize/maximize/close — the app runs frame:false (electron.cjs),
// so there's no OS titlebar to draw these for us. Glyphs match the mockup's
// own window-chrome treatment (Recolor - Redesign.dc.html, canvas 2B: a
// plain "— ▫ ✕" in JetBrains Mono) rather than icon graphics.

import React, { useEffect, useState } from "react";
import { minimizeWindow, toggleMaximizeWindow, closeWindow, isWindowMaximized, onWindowMaximizedChanged } from "@/services/electronAPI";

const WindowControls: React.FC = () => {
    const [maximized, setMaximized] = useState(false);

    useEffect(() => {
        isWindowMaximized().then(setMaximized);
        return onWindowMaximizedChanged(setMaximized);
    }, []);

    return (
        <div className="flex items-stretch self-stretch" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
            <button
                type="button"
                title="Minimize"
                onClick={() => minimizeWindow()}
                className="w-11 flex items-center justify-center font-mono text-sm text-fg-secondary hover:bg-white/8 hover:text-fg transition-colors duration-100 ease-taller"
            >
                &#x2014;
            </button>
            <button
                type="button"
                title={maximized ? "Restore" : "Maximize"}
                onClick={() => toggleMaximizeWindow()}
                className="w-11 flex items-center justify-center text-fg-secondary hover:bg-white/8 hover:text-fg transition-colors duration-100 ease-taller"
            >
                {maximized ? (
                    <span className="relative block w-[11px] h-[11px]">
                        <span className="absolute left-0 top-[3px] w-[8px] h-[8px] border border-current" />
                        <span className="absolute left-[3px] top-0 w-[8px] h-[8px] border border-current bg-surface" />
                    </span>
                ) : (
                    <span className="block w-[10px] h-[10px] border border-current" />
                )}
            </button>
            <button
                type="button"
                title="Close"
                onClick={() => closeWindow()}
                className="w-11 flex items-center justify-center font-mono text-sm text-fg-secondary hover:bg-danger hover:text-ink transition-colors duration-100 ease-taller"
            >
                &#x2715;
            </button>
        </div>
    );
};

export default WindowControls;
