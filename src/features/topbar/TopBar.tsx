// src/features/topbar/TopBar.tsx
// One 46px bar, per the "Turno 2" redesign (Recolor - Redesign.dc.html,
// canvas 2C): identity, document tabs, and undo/redo share a single row —
// previously (design system §8) this was split into a 48px AppBar and a
// separate 36px tab row. This bar IS the window's titlebar (electron.cjs
// runs frame: false) — it's marked as the drag region, with every
// interactive element inside it explicitly opted back out via no-drag, and
// ends in WindowControls (custom minimize/maximize/close, since there's no
// OS chrome to draw them anymore). Bake/Export moved to RightSidebar
// (they're per-document actions, not window chrome, and were competing with
// the titlebar for space).

import React from "react";
import { MdAdd, MdClose, MdUndo, MdRedo } from "react-icons/md";
import icon from "@/assets/app-icon2.png";
import TopBarMenu, { type MenuGroup } from "./TopBarMenu";
import WindowControls from "./WindowControls";
import { toggleMaximizeWindow } from "@/services/electronAPI";

interface Tab {
    id: string;
    name: string;
    active: boolean;
}

interface TopBarProps {
    tabs: Tab[];
    onSelectTab: (id: string) => void;
    onCloseTab: (id: string) => void;
    onAddTab: () => void;
    menuGroups: MenuGroup[];
    // Start screen: this is still the window's titlebar (frame:false leaves
    // no OS chrome), but nothing that only makes sense with a document open
    // — tabs, the new-tab button, undo/redo — belongs on it yet. See App.tsx.
    minimal?: boolean;
}

// 48, like the context bar: the chrome runs on an 8px rhythm.
const BAR_H = 48;
const noDrag = { WebkitAppRegion: "no-drag" } as React.CSSProperties;

export const TopBar: React.FC<TopBarProps> = ({ tabs, onSelectTab, onCloseTab, onAddTab, menuGroups, minimal }) => (
    <div
        className="flex items-center gap-1 bg-surface border-b border-border pl-1 shrink-0"
        style={{ height: BAR_H, WebkitAppRegion: "drag" } as React.CSSProperties}
        // Double-click-to-maximize is native titlebar behavior — frame:false
        // drops it, so it's re-added by hand on the same drag region.
        onDoubleClick={() => toggleMaximizeWindow()}
    >
        <img src={icon} alt="Taller" className="h-6 w-6 mx-2" draggable={false} style={{ userSelect: "none" }} />
        <div style={noDrag}>
            <TopBarMenu groups={menuGroups} />
        </div>
        <div className="w-px h-6 bg-border-subtle mx-2" />
        <span className="text-sm font-bold text-fg tracking-tight">Taller</span>

        {!minimal && <div className="w-px h-6 bg-border-subtle mx-2" />}

        {/* Document tabs */}
        <div className="flex items-stretch self-stretch overflow-x-auto" style={noDrag}>
            {!minimal && tabs.map((tab) => (
                <div
                    key={tab.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectTab(tab.id)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectTab(tab.id);
                        }
                    }}
                    className={`group flex items-center gap-2 px-3.5 cursor-pointer select-none whitespace-nowrap border-t-2 transition-colors duration-150 ease-taller
                        ${tab.active
                            ? "bg-canvas text-fg border-t-sun"
                            : "text-fg-secondary hover:text-fg hover:bg-white/[0.04] border-t-transparent"}`}
                >
                    <span className="text-[12.5px] font-semibold">{tab.name}</span>
                    <button
                        type="button"
                        title="Close tab"
                        onClick={(e) => {
                            e.stopPropagation();
                            onCloseTab(tab.id);
                        }}
                        className="w-4 h-4 flex items-center justify-center rounded-sm text-fg-secondary opacity-0 group-hover:opacity-100 hover:text-fg hover:bg-white/10 transition-all duration-100 ease-taller"
                    >
                        <MdClose className="text-sm" />
                    </button>
                </div>
            ))}

            {!minimal && (
                <button
                    type="button"
                    title="Open another painting"
                    onClick={onAddTab}
                    className="w-9 flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-white/5 transition-colors duration-100 ease-taller"
                >
                    <MdAdd className="text-lg" />
                </button>
            )}
        </div>

        <div className="flex-1" />

        {/* Undo/redo: always disabled for now — no undo system exists yet
            (see the disabled Edit ▸ Undo/Redo menu items in App.tsx, the
            same "documented future work" stub this mirrors). */}
        {!minimal && (
            <>
                <div className="flex mr-1" style={noDrag}>
                    <button
                        type="button"
                        disabled
                        title="Undo (not implemented yet)"
                        className="w-8 h-8 flex items-center justify-center border border-border text-fg-disabled disabled:cursor-not-allowed"
                    >
                        <MdUndo className="text-base" />
                    </button>
                    <button
                        type="button"
                        disabled
                        title="Redo (not implemented yet)"
                        className="w-8 h-8 flex items-center justify-center border border-border border-l-0 text-fg-disabled disabled:cursor-not-allowed"
                    >
                        <MdRedo className="text-base" />
                    </button>
                </div>

                <div className="w-px h-6 bg-border-subtle mx-1" />
            </>
        )}
        <WindowControls />
    </div>
);

// Tab logic (add/close/select) is controlled by the parent (App), this is only the UI.

export default TopBar;
