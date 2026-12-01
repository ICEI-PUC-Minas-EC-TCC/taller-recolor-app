// src/features/onboarding/OnboardingPanel.tsx
// First-run walkthrough (mockup 2F), shown once automatically and reachable
// anytime via the Home screen's "Learn the two strokes" entry. Content
// describes THIS app's real interaction rather than the mockup's copy. Step 1
// used to teach "drag inside, right-drag just outside"; since the drawn lines
// became a barrier for Higra (and SAM2 snaps to the areas they enclose), a
// click inside is the whole gesture and a right-click outside is no longer
// needed — telling people to make one taught them a step that could only hurt.

import React, { useState } from "react";
import { MdClose } from "react-icons/md";

interface OnboardingPanelProps {
    open: boolean;
    onClose: () => void;
}

const STEPS = [
    {
        eyebrow: "Step 1 of 3",
        title: "One click is usually enough.",
        body: (
            <>
                Click inside the area you want — that's <strong className="text-success font-semibold">foreground</strong>.
                The painting's black lines work as walls, so the selection fills the area and stops at them. If it takes
                too much, right-click the part that doesn't belong — <strong className="text-danger font-semibold">background</strong>.
                Clicking <em>on</em> a black line selects the drawing itself. When the preview looks right, hit{" "}
                <strong className="text-fg font-semibold">Create layer</strong> (or Enter); Esc starts over.
            </>
        ),
        illustration: (
            <div className="flex items-center gap-3">
                <div className="w-20 h-20 border border-border-strong flex items-center justify-center gap-2 bg-canvas">
                    <span className="w-3 h-3 rounded-full bg-success" />
                    <span className="w-3 h-3 rounded-full bg-danger" />
                </div>
                <span className="font-mono text-fg-secondary">→</span>
                <div className="w-20 h-20 border-2 border-sun bg-canvas" />
                <span className="font-mono text-fg-secondary">→</span>
                <div className="w-20 h-20 border border-border-strong bg-vermilion/70" />
            </div>
        ),
    },
    {
        eyebrow: "Step 2 of 3",
        title: "Give it a pigment.",
        body: (
            <>
The inspector's <strong className="text-fg font-semibold">Layer</strong> block appears with the five
                pigments in it (or add your own). The colour shifts to match — the brushstroke, cracks and highlights
                stay exactly as painted. The <strong className="text-fg font-semibold">Intensity</strong> slider
                controls how much of the shift lands.
            </>
        ),
        illustration: (
            <div className="flex items-center gap-2.5">
                {["#D9A227", "#C2452D", "#215C7E", "#2E7256", "#EDE6D6"].map((c) => (
                    <span key={c} className="w-8 h-8 rounded-full" style={{ backgroundColor: c, boxShadow: "0 0 0 1px var(--color-border-strong)" }} />
                ))}
            </div>
        ),
    },
    {
        eyebrow: "Step 3 of 3",
        title: "Choose your engine.",
        body: (
            <>
The option bar's <strong className="text-fg font-semibold">Method</strong> switch picks which backend
                answers your strokes — Higra is a fast hierarchical partition, SAM2 is a promptable transformer.
                <strong className="text-fg font-semibold"> Compare</strong> is a mode, not a third method: it runs both
                at once, side by side, so you can see which one reads this painting better.
            </>
        ),
        illustration: (
            <div className="flex items-center gap-4">
                <div className="flex">
                    <span className="font-label text-[11px] font-semibold uppercase tracking-wide text-fg border-b-2 border-b-sun px-3 py-2">Higra</span>
                    <span className="font-label text-[11px] font-semibold uppercase tracking-wide text-fg-secondary border-b-2 border-b-transparent px-3 py-2">SAM2</span>
                </div>
                <span className="font-label text-[11px] font-semibold uppercase tracking-wide text-fg-secondary border border-border px-3 py-2">Compare</span>
            </div>
        ),
    },
];

const OnboardingPanel: React.FC<OnboardingPanelProps> = ({ open, onClose }) => {
    const [step, setStep] = useState(0);

    if (!open) return null;
    const current = STEPS[step];
    const isLast = step === STEPS.length - 1;

    function finish() {
        setStep(0);
        onClose();
    }

    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 animate-fade-in" onClick={finish} role="presentation">
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Getting started"
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-2 border border-border shadow-lg w-[560px] max-w-[90vw] animate-scale-in"
            >
                <div className="flex items-center justify-between px-4 h-9 border-b border-border-subtle">
                    <span className="font-mono text-[11px] text-fg-secondary">first run</span>
                    <button type="button" onClick={finish} aria-label="Close" className="w-6 h-6 flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-white/10 transition-colors duration-100 ease-taller">
                        <MdClose className="text-base" />
                    </button>
                </div>

                <div className="p-7" key={step}>
                    <div className="font-label text-[10px] font-semibold uppercase tracking-wide text-fg-secondary mb-3 animate-fade-in">
                        {current.eyebrow}
                    </div>
                    <h3 className="text-2xl font-black text-fg tracking-tight mb-3 max-w-[22ch] animate-fade-in">{current.title}</h3>
                    <p className="text-sm text-fg-secondary leading-relaxed mb-6 max-w-[54ch] animate-fade-in">{current.body}</p>

                    <div className="mb-6 animate-fade-in">{current.illustration}</div>

                    <div className="flex items-center gap-3.5">
                        {isLast ? (
                            <button
                                type="button"
                                onClick={finish}
                                className="bg-sun text-ink font-semibold text-sm px-4 py-3 hover:bg-sun-hover active:bg-sun-pressed transition-colors duration-100 ease-taller"
                            >
                                Start recoloring
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setStep((s) => s + 1)}
                                className="bg-sun text-ink font-semibold text-sm px-4 py-3 hover:bg-sun-hover active:bg-sun-pressed transition-colors duration-100 ease-taller"
                            >
                                Next
                            </button>
                        )}
                        <button type="button" onClick={finish} className="text-fg-secondary text-sm font-medium hover:text-fg transition-colors duration-100 ease-taller">
                            Skip
                        </button>
                        <div className="flex-1" />
                        <div className="flex gap-1.5">
                            {STEPS.map((_, i) => (
                                <span key={i} className="h-1 w-5" style={{ backgroundColor: i === step ? "var(--color-sun)" : "var(--color-border)" }} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OnboardingPanel;
