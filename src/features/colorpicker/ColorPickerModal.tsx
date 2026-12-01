// src/features/colorpicker/ColorPickerModal.tsx
// Adds a custom color to the palette. This file existed as a stub that nothing
// imported, next to a "+" swatch button that had no onClick — so there was no
// way to use any color outside the five defaults. Both ends are wired now.
//
// Deliberately a hex/eyedropper form rather than a hand-built saturation/hue
// square: <input type="color"> gives the OS picker (which users already know,
// and which is keyboard accessible for free), and a hex field covers pasting a
// value out of a reference image or a palette document.

import React, { useEffect, useRef, useState } from "react";
import { MdClose } from "react-icons/md";

interface ColorPickerModalProps {
    open: boolean;
    onClose: () => void;
    onAddColor: (hex: string) => void;
    initial?: string;
}

const HEX_RE = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeHex(value: string): string | null {
    if (!HEX_RE.test(value.trim())) return null;
    const clean = value.trim().replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    return `#${full.toUpperCase()}`;
}

const ColorPickerModal: React.FC<ColorPickerModalProps> = ({ open, onClose, onAddColor, initial = "#8A6C51" }) => {
    const [value, setValue] = useState(initial);
    const [text, setText] = useState(initial);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!open) return;
        setValue(initial);
        setText(initial);
        // focus the hex field so the dialog is usable without reaching for the
        // mouse, and so Escape/Enter land somewhere sensible
        const id = window.setTimeout(() => inputRef.current?.focus(), 0);
        return () => window.clearTimeout(id);
    }, [open, initial]);

    useEffect(() => {
        if (!open) return;
        function onKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") onClose();
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const normalized = normalizeHex(text);
    const valid = normalized !== null;

    function commit() {
        if (!normalized) return;
        onAddColor(normalized);
        onClose();
    }

    return (
        <div
            className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 animate-fade-in"
            onClick={onClose}
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Add color"
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-3 border border-border shadow-lg w-72 animate-scale-in"
            >
                <div className="flex items-center justify-between px-4 h-11 border-b border-border-subtle">
                    <h3 className="text-fg text-sm font-semibold">Add Color</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="w-6 h-6 flex items-center justify-center rounded-sm text-fg-secondary hover:text-fg hover:bg-white/10 transition-colors duration-100 ease-taller"
                    >
                        <MdClose className="text-base" />
                    </button>
                </div>

                <div className="p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                        <input
                            type="color"
                            value={valid ? normalized : value}
                            onChange={(e) => { setValue(e.target.value); setText(e.target.value.toUpperCase()); }}
                            aria-label="Pick a color"
                            className="w-14 h-14 border border-border bg-transparent cursor-pointer p-0"
                        />
                        <label className="flex-1 flex flex-col gap-1">
                            <span className="text-[10px] font-semibold tracking-wide uppercase text-fg-secondary">Hex</span>
                            <input
                                ref={inputRef}
                                type="text"
                                value={text}
                                spellCheck={false}
                                onChange={(e) => setText(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter" && valid) commit(); }}
                                className={`h-8 px-2 bg-bg font-mono text-sm text-fg border transition-colors duration-100 ease-taller
                                    ${valid ? "border-border focus:border-sun" : "border-danger"}
                                    focus:outline-none`}
                            />
                        </label>
                    </div>

                    {!valid && (
                        <p className="text-[11px] text-danger">
                            Use a hex color like #8A6C51 or #FA0.
                        </p>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-8 px-3 text-sm font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 transition-colors duration-100 ease-taller"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={commit}
                            disabled={!valid}
                            className="h-8 px-3 rounded-sm text-sm font-semibold text-ink bg-sun hover:bg-sun-hover active:bg-sun-pressed disabled:opacity-30 disabled:cursor-not-allowed disabled:bg-surface-3 disabled:text-fg-disabled transition-colors duration-100 ease-taller"
                        >
                            Add
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ColorPickerModal;
