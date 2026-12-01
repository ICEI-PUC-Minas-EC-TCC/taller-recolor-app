// src/features/sidebar/Section.tsx
// One block of the inspector. The inspector is a single contextual column
// (see RightSidebar.tsx for why the tabs went away), so these headings are
// the only structure it has — which means every block draws them
// identically, and a block with nothing to say does not render at all.
//
// Rhythm, deliberately: 16px side padding, 12px above and below each block
// so consecutive blocks sit 24px apart, 8px from a label to its content.
// The divider is border-subtle, not border — the blocks are separated, not
// framed. Nothing in here gets a box: with Image, Selection, Layer, Layers
// and Reference all present at once, five outlined cards would read as a
// dashboard, and this is meant to read as one column of an instrument.

import React from "react";

interface SectionProps {
    title: string;
    /** Right-aligned metadata in the heading row (a count, a size, a unit). */
    aside?: React.ReactNode;
    children: React.ReactNode;
    /** Only for the first block, which sits against the panel's top edge. */
    first?: boolean;
    /**
     * Animate this block in. For blocks that come and go with the work
     * (Selection, Layer) — a block that is always present must not animate,
     * or the panel twitches on every unrelated re-render.
     */
    transient?: boolean;
}

const Section: React.FC<SectionProps> = ({ title, aside, children, first, transient }) => (
    <section
        className={`px-4 pb-3 ${first ? "pt-4" : "pt-3 border-t border-border-subtle"} ${transient ? "animate-block-in" : ""}`}
    >
        <div className="flex items-baseline justify-between gap-2 mb-2">
            <h2 className="section-label">{title}</h2>
            {aside !== undefined && <span className="font-mono text-[11px] text-fg-secondary">{aside}</span>}
        </div>
        {children}
    </section>
);

export default Section;
