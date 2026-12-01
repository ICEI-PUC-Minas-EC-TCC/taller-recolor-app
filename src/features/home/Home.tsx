// src/features/home/Home.tsx
// The Start screen. It now owns the whole window: App renders no tool rail,
// no inspector and no document actions until a painting is open (see the
// `hasDocument` branch there), so this is a real state of the application
// rather than an empty state sitting inside the editor. Opening a painting
// is a transition into the workshop — the way it works in every editor that
// respects the difference between "no document" and "document".
//
// Everything here is real: the Recent list is the actual .jotg history with
// real layer counts, "Benchmark & test corpus" opens a genuine ground-truth
// pair, "Learn the two strokes" opens the onboarding panel. No fabricated
// version/engine footer (see the redesign plan's scope cuts).

import React from "react";
import { MdAddPhotoAlternate, MdFolderOpen, MdClose, MdScience, MdSchool, MdChevronRight } from "react-icons/md";
import icon from "@/assets/app-icon2.png";
import type { RecentProjectEntry } from "@/services/recentProjects";

interface HomeProps {
    onOpenImage: () => void;
    onOpenProject: () => void;
    recentProjects: RecentProjectEntry[];
    onOpenRecent: (path: string) => void;
    onRemoveRecent: (path: string) => void;
    onOpenSample: () => void;
    onOpenOnboarding: () => void;
}

function formatRelativeDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
}

const CORNER_BASE = "absolute w-4 h-4 border-border-strong";

const Home: React.FC<HomeProps> = ({
    onOpenImage,
    onOpenProject,
    recentProjects,
    onOpenRecent,
    onRemoveRecent,
    onOpenSample,
    onOpenOnboarding,
}) => (
    <div className="flex flex-col items-center justify-center w-full h-full gap-7 overflow-y-auto py-10 px-6">

        <div className="relative border-2 border-dashed border-border py-12 px-14 flex flex-col items-center gap-6 max-w-xl">
            <span className={`${CORNER_BASE} top-2 left-2 border-t-2 border-l-2`} />
            <span className={`${CORNER_BASE} top-2 right-2 border-t-2 border-r-2`} />
            <span className={`${CORNER_BASE} bottom-2 left-2 border-b-2 border-l-2`} />
            <span className={`${CORNER_BASE} bottom-2 right-2 border-b-2 border-r-2`} />

            <div className="flex flex-col items-center gap-3">
                <img src={icon} alt="" className="w-14 h-14" draggable={false} />
                {/* The wordmark is one of the few places "Papel" is still
                    allowed to be the text colour — branding, not chrome. */}
                <div className="font-label text-[15px] font-bold uppercase tracking-[0.32em] text-paper pl-[0.32em]">
                    Taller
                </div>
            </div>

            <div className="text-center">
                <h1 className="text-[32px] leading-tight font-black text-fg tracking-tight text-balance">
                    Bring the colour back to a painting.
                </h1>
                <p className="text-sm text-fg-secondary mt-3 max-w-md text-pretty">
                    Open a grayscale photograph of a work, mark the region you know the colour of, and Taller returns
                    it — keeping every brushstroke, crack and highlight intact.
                </p>
            </div>

            <div className="flex gap-3">
                <button
                    type="button"
                    onClick={onOpenImage}
                    className="flex items-center gap-2 px-4 h-11 text-sm font-semibold text-ink bg-sun hover:bg-sun-hover active:bg-sun-pressed transition-colors duration-100 ease-taller"
                >
                    <MdAddPhotoAlternate className="text-lg" />
                    Open painting
                </button>
                <button
                    type="button"
                    onClick={onOpenProject}
                    className="flex items-center gap-2 px-4 h-11 text-sm font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-3 transition-colors duration-100 ease-taller"
                >
                    <MdFolderOpen className="text-lg" />
                    Open project
                </button>
            </div>
        </div>

        {recentProjects.length > 0 && (
            <div className="w-full max-w-md">
                <div className="flex items-baseline justify-between px-1 mb-2">
                    <h2 className="section-label">Recent</h2>
                    <span className="font-mono text-[11px] text-fg-secondary">{recentProjects.length}</span>
                </div>
                <ul className="flex flex-col">
                    {recentProjects.map((p) => (
                        <li
                            key={p.path}
                            role="button"
                            tabIndex={0}
                            onClick={() => onOpenRecent(p.path)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    onOpenRecent(p.path);
                                }
                            }}
                            // The most recent entry used to carry an ochre
                            // edge, which reads as "selected" when all it
                            // means is "newest". Ochre is for decisions.
                            className="group flex items-center gap-3 h-14 px-2.5 cursor-pointer border-l-2 border-l-transparent hover:border-l-border-strong hover:bg-surface-3 transition-colors duration-100 ease-taller"
                        >
                            <img
                                src={p.thumbnail}
                                alt=""
                                className="w-10 h-10 border border-border object-cover shrink-0 bg-surface-3"
                                draggable={false}
                            />
                            <div className="flex-1 min-w-0 text-left">
                                <div className="text-sm text-fg truncate font-medium">{p.title}</div>
                                <div className="text-[11px] text-fg-secondary mt-0.5">
                                    {p.layerCount !== undefined && <>{p.layerCount} layer{p.layerCount === 1 ? "" : "s"} · </>}
                                    {formatRelativeDate(p.lastOpened)}
                                </div>
                            </div>
                            <button
                                type="button"
                                title="Remove from recent"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveRecent(p.path);
                                }}
                                className="w-6 h-6 flex items-center justify-center text-fg-secondary opacity-0 group-hover:opacity-100 hover:text-fg hover:bg-white/10 transition-opacity duration-100 ease-taller shrink-0"
                            >
                                <MdClose className="text-sm" />
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        )}

        <div className="w-full max-w-md flex flex-col gap-px bg-border border border-border">
            <button
                type="button"
                onClick={onOpenOnboarding}
                className="group flex items-center gap-3 h-12 px-3.5 bg-surface hover:bg-surface-3 active:bg-surface-4 transition-colors duration-100 ease-taller text-left"
            >
                <MdSchool className="text-lg text-fg-secondary shrink-0" />
                <span className="flex-1 text-[13px] font-semibold text-fg">Learn the two strokes</span>
                <MdChevronRight className="text-fg-secondary shrink-0 transition-transform duration-100 ease-taller group-hover:translate-x-0.5" />
            </button>
            <button
                type="button"
                onClick={onOpenSample}
                title="Opens a real black-and-white/colour ground-truth pair from the test corpus"
                className="group flex items-center gap-3 h-12 px-3.5 bg-surface hover:bg-surface-3 active:bg-surface-4 transition-colors duration-100 ease-taller text-left"
            >
                <MdScience className="text-lg text-fg-secondary shrink-0" />
                <span className="flex-1 text-[13px] font-semibold text-fg">Benchmark &amp; test corpus</span>
                <MdChevronRight className="text-fg-secondary shrink-0 transition-transform duration-100 ease-taller group-hover:translate-x-0.5" />
            </button>
        </div>
    </div>
);

export default Home;
