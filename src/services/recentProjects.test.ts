import { describe, it, expect, beforeEach } from "vitest";
import { getRecentProjects, addRecentProject, removeRecentProject } from "./recentProjects";

function entry(path: string, overrides: Partial<Parameters<typeof addRecentProject>[0]> = {}) {
    return { path, title: path, thumbnail: "data:,", lastOpened: "2026-01-01T00:00:00.000Z", ...overrides };
}

describe("recentProjects", () => {
    beforeEach(() => localStorage.clear());

    it("starts empty", () => {
        expect(getRecentProjects()).toEqual([]);
    });

    it("adds an entry to the front", () => {
        addRecentProject(entry("/a.jotg"));
        expect(getRecentProjects()).toHaveLength(1);
        expect(getRecentProjects()[0].path).toBe("/a.jotg");
    });

    it("moves an existing path to the front instead of duplicating it", () => {
        addRecentProject(entry("/a.jotg"));
        addRecentProject(entry("/b.jotg"));
        addRecentProject(entry("/a.jotg", { title: "A renamed" }));

        const list = getRecentProjects();
        expect(list).toHaveLength(2);
        expect(list[0].path).toBe("/a.jotg");
        expect(list[0].title).toBe("A renamed");
    });

    it("caps the list at 8 entries, dropping the oldest", () => {
        for (let i = 0; i < 10; i++) {
            addRecentProject(entry(`/p${i}.jotg`));
        }
        const list = getRecentProjects();
        expect(list).toHaveLength(8);
        expect(list[0].path).toBe("/p9.jotg");
        expect(list.some((p) => p.path === "/p0.jotg")).toBe(false);
    });

    it("removes an entry by path", () => {
        addRecentProject(entry("/a.jotg"));
        removeRecentProject("/a.jotg");
        expect(getRecentProjects()).toEqual([]);
    });

    it("carries an optional layerCount through", () => {
        addRecentProject(entry("/a.jotg", { layerCount: 3 }));
        expect(getRecentProjects()[0].layerCount).toBe(3);
    });

    it("leaves layerCount undefined when not provided", () => {
        addRecentProject(entry("/a.jotg"));
        expect(getRecentProjects()[0].layerCount).toBeUndefined();
    });
});
