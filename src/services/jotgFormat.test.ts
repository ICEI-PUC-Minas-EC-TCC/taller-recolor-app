import { describe, it, expect } from "vitest";
import { buildJotgBytes, parseJotgBytes, suggestedJotgFileName, JOTG_SCHEMA_VERSION } from "./jotgFormat";

function fakeDataUrl(content: string): string {
    return `data:image/png;base64,${btoa(content)}`;
}

describe("jotgFormat", () => {
    it("round-trips a project with layers through build/parse", async () => {
        const input = {
            title: "Composição Construtiva",
            author: "Lucas",
            imageWidth: 100,
            imageHeight: 80,
            imageDataUrl: fakeDataUrl("base-image-bytes"),
            thumbnailDataUrl: fakeDataUrl("thumb-bytes"),
            layers: [
                { id: "layer-1", name: "Layer 1", color: "#F9B907", intensity: 80, visible: true, maskDataUrl: fakeDataUrl("mask-1-bytes") },
                { id: "layer-2", name: "Layer 2", color: "#E52B08", intensity: 50, visible: false, maskDataUrl: fakeDataUrl("mask-2-bytes") },
            ],
            palette: ["#F9B907", "#E52B08"],
        };

        const bytes = await buildJotgBytes(input);
        expect(bytes).toBeInstanceOf(Uint8Array);

        const parsed = await parseJotgBytes(bytes);

        expect(parsed.schemaVersion).toBe(JOTG_SCHEMA_VERSION);
        expect(parsed.title).toBe(input.title);
        expect(parsed.author).toBe(input.author);
        expect(parsed.imageWidth).toBe(100);
        expect(parsed.imageHeight).toBe(80);
        expect(parsed.imageDataUrl).toBe(input.imageDataUrl);
        expect(parsed.thumbnailDataUrl).toBe(input.thumbnailDataUrl);
        expect(parsed.palette).toEqual(input.palette);
        expect(parsed.layers).toHaveLength(2);
        expect(parsed.layers[0]).toMatchObject({
            id: "layer-1", name: "Layer 1", color: "#F9B907", intensity: 80, visible: true,
            maskDataUrl: input.layers[0].maskDataUrl,
        });
        expect(parsed.layers[1]).toMatchObject({ id: "layer-2", visible: false, maskDataUrl: input.layers[1].maskDataUrl });
        expect(typeof parsed.createdAt).toBe("string");
        expect(parsed.createdAt.length).toBeGreaterThan(0);
    });

    it("keeps a layer's gradient, and a layer without one stays without", async () => {
        const to = { lowlight: "#1F3A1C", main: "#5E8C4A", highlight: "#B9D3A0" };
        const bytes = await buildJotgBytes({
            title: "Gradiente", author: "", imageWidth: 10, imageHeight: 10,
            imageDataUrl: fakeDataUrl("img"), thumbnailDataUrl: fakeDataUrl("th"), palette: [],
            layers: [
                { id: "a", name: "Coat", color: "#D9822B", intensity: 80, visible: true, maskDataUrl: fakeDataUrl("m"),
                  method: "valueRamp" as const, rampLowlight: "#7A3A12", rampHighlight: "#F2C48A",
                  gradientTo: to, gradientDirection: "down" as const },
                { id: "b", name: "Hat", color: "#56443A", intensity: 80, visible: true, maskDataUrl: fakeDataUrl("n"),
                  method: "valueRamp" as const },
            ],
        });
        const parsed = await parseJotgBytes(bytes);
        expect(parsed.layers[0]).toMatchObject({ gradientTo: to, gradientDirection: "down" });
        expect(parsed.layers[1].gradientTo).toBeUndefined();
    });

    it("round-trips a project with no layers", async () => {
        const bytes = await buildJotgBytes({
            title: "Empty",
            author: "",
            imageWidth: 10,
            imageHeight: 10,
            imageDataUrl: fakeDataUrl("img"),
            thumbnailDataUrl: fakeDataUrl("thumb"),
            layers: [],
            palette: [],
        });
        const parsed = await parseJotgBytes(bytes);
        expect(parsed.layers).toEqual([]);
        expect(parsed.palette).toEqual([]);
    });

    it("suggestedJotgFileName sanitizes unsafe filename characters", () => {
        expect(suggestedJotgFileName("My: Painting / Study")).toBe("My_ Painting _ Study.jotg");
        expect(suggestedJotgFileName("  ")).toBe("project.jotg");
    });
});
