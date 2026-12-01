// src/features/topbar/TopBarMenu.tsx
// Single hamburger button opening the app's full command menu (design doc
// §19: File/Edit/Image/Selection/Layer/Analysis/View/Help), living in the
// AppBar's "main menu / hamburger" slot (§8.2) — one dropdown listing every
// group as a labeled section, not eight separate top-level menu buttons
// (there isn't horizontal room for that at 48px next to the document title/
// Bake/Export).
//
// docs/roadmap.md Fase A calls for "the navigation skeleton" to exist, not
// full functionality — most items here are disabled placeholders (same
// pattern as the Auto Segment tool button: visible, labeled, inert until the
// feature behind it lands). Only items with a real handler already
// available at the App level are wired up.

import React, { useEffect, useRef, useState } from "react";
import { MdMenu } from "react-icons/md";

export interface MenuItem {
    label: string;
    onClick?: () => void;
    disabled?: boolean;
    shortcut?: string;
}

export interface MenuGroup {
    label: string;
    items: MenuItem[];
}

interface TopBarMenuProps {
    groups: MenuGroup[];
}

const TopBarMenu: React.FC<TopBarMenuProps> = ({ groups }) => {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;
        function onPointerDown(e: PointerEvent) {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        }
        function onKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") setOpen(false);
        }
        window.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                title="Menu"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className={`w-8 h-8 flex items-center justify-center rounded-sm transition-colors duration-100 ease-taller
                    ${open ? "text-fg bg-white/8" : "text-fg-secondary hover:text-fg hover:bg-white/5"}`}
            >
                <MdMenu className="text-xl" />
            </button>

            {open && (
                <div
                    role="menu"
                    className="absolute left-0 top-full mt-1 z-50 w-60 max-h-[70vh] overflow-y-auto border border-border bg-surface-3 shadow-lg py-1"
                >
                    {groups.map((group, gi) => (
                        <div key={group.label} className={gi > 0 ? "border-t border-border-subtle mt-1 pt-1" : undefined}>
                            <div className="px-3 py-1 text-[10px] font-semibold tracking-wide uppercase text-fg-disabled">
                                {group.label}
                            </div>
                            {group.items.map((item) => (
                                <button
                                    key={item.label}
                                    type="button"
                                    role="menuitem"
                                    disabled={item.disabled}
                                    onClick={() => {
                                        if (item.disabled) return;
                                        item.onClick?.();
                                        setOpen(false);
                                    }}
                                    className="w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-[13px]
                                        text-fg-secondary enabled:hover:bg-white/8 enabled:hover:text-fg
                                        disabled:text-fg-disabled disabled:cursor-not-allowed transition-colors duration-100 ease-taller"
                                >
                                    <span>{item.label}</span>
                                    {item.shortcut && (
                                        <span className="text-[10px] font-mono text-fg-disabled">{item.shortcut}</span>
                                    )}
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default TopBarMenu;
