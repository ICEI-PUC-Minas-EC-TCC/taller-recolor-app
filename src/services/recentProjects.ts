// src/services/recentProjects.ts
// Small localStorage-backed "recent .jotg projects" list for the Home/empty
// state (design doc §18/§45.4, Placeholder.tsx). No backend, no login
// (docs/roadmap.md — the app stays local-first for now) — just enough
// persistence to show thumbnails of projects the user can reopen with one
// click, keyed by absolute file path (the actual reopen goes through
// window.electronAPI.openProjectPath, not this module).

export interface RecentProjectEntry {
    path: string;
    title: string;
    thumbnail: string; // PNG data URL
    lastOpened: string; // ISO timestamp
    // Optional — entries written before this field existed won't have it;
    // the Home screen just omits the "N layers" bit for those instead of
    // showing "undefined layers".
    layerCount?: number;
}

const STORAGE_KEY = "recolor.recentProjects.v1";
const MAX_ENTRIES = 8;

export function getRecentProjects(): RecentProjectEntry[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// Upserts by path (an existing entry moves to the front instead of being
// duplicated) and caps the list at MAX_ENTRIES, dropping the oldest.
export function addRecentProject(entry: RecentProjectEntry): void {
    const rest = getRecentProjects().filter((p) => p.path !== entry.path);
    const next = [entry, ...rest].slice(0, MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function removeRecentProject(path: string): void {
    const next = getRecentProjects().filter((p) => p.path !== path);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}
