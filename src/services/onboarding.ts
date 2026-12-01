// src/services/onboarding.ts
// Whether the user has already seen the first-run walkthrough
// (OnboardingPanel.tsx) — same tiny localStorage-flag pattern as
// recentProjects.ts, just a boolean instead of a list.

const STORAGE_KEY = "recolor.onboarding.seen.v1";

export function hasSeenOnboarding(): boolean {
    try {
        return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return true; // no localStorage (unlikely) — don't force it on every load
    }
}

export function markOnboardingSeen(): void {
    try {
        localStorage.setItem(STORAGE_KEY, "1");
    } catch {
        // ignore — worst case the panel reappears next launch
    }
}
