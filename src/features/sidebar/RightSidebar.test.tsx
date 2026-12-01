// src/features/sidebar/RightSidebar.test.tsx
// The inspector's one structural rule, pinned: a block is present exactly
// when it has something to say, and absent otherwise — no empty states, no
// "No layers yet." occupying a third of the window. That rule is invisible
// to the type system and easy to undo by accident (one `<Section>` moved
// outside its guard and the panel is a dashboard again), so it is asserted
// here rather than left to be re-noticed in a screenshot.
//
// Also covers the states the panel is actually in during a session — freshly
// opened, live selection, layers with one being edited — which is most of
// what there is to get wrong about a contextual panel.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RightSidebar from "./RightSidebar";
import type { Layer, SelectionInfo } from "@/types/app";

function makeLayer(name: string, color: string, over: Partial<Layer> = {}): Layer {
    return {
        id: name,
        name,
        maskAlpha: new Uint8ClampedArray(4),
        color,
        intensity: 74,
        visible: true,
        ...over,
    };
}

const noop = () => {};

function renderPanel(over: Partial<React.ComponentProps<typeof RightSidebar>> = {}) {
    return render(
        <RightSidebar
            imageName="abstract_house.jpg"
            imageWidth={1314}
            imageHeight={2000}
            selection={null}
            onCreateLayer={noop}
            onClearSelection={noop}
            layers={[]}
            activeLayerId={null}
            onSelectLayer={noop}
            onToggleLayerVisibility={noop}
            onRemoveLayer={noop}
            onRenameLayer={noop}
            onSelectColor={noop}
            onIntensityChange={noop}
            onMethodChange={noop}
            onRampLowlightChange={noop}
            onRampHighlightChange={noop}
            referenceResult={null}
            onLoadReference={noop}
            onClearReference={noop}
            {...over}
        />
    );
}

const markerSelection: SelectionInfo = {
    source: "select",
    pixels: 179_000,
    fraction: 0.064,
    markers: { fg: 3, bg: 2 },
    method: "Higra",
};

describe("RightSidebar — freshly opened image", () => {
    it("shows the document and the reference entry point, and nothing else", () => {
        renderPanel();
        expect(screen.getByText("abstract_house.jpg")).toBeInTheDocument();
        expect(screen.getByText(/1314 × 2000/)).toBeInTheDocument();
        expect(screen.getByText("No reference loaded")).toBeInTheDocument();

        // The three blocks that have nothing to say must not be rendered at
        // all — not rendered as an empty state, not rendered as a heading.
        expect(screen.queryByText("Selection")).not.toBeInTheDocument();
        expect(screen.queryByText("Layer")).not.toBeInTheDocument();
        expect(screen.queryByText("Layers")).not.toBeInTheDocument();
    });
});

describe("RightSidebar — live selection", () => {
    it("reports measured area, pixels and the user's own marker strokes", () => {
        renderPanel({ selection: markerSelection });
        expect(screen.getByText("6.4%")).toBeInTheDocument();
        expect(screen.getByText("179k")).toBeInTheDocument();
        expect(screen.getByText("3 foreground")).toBeInTheDocument();
        expect(screen.getByText("2 background")).toBeInTheDocument();
        expect(screen.getByText("Create layer")).toBeInTheDocument();
    });

    it("omits the marker line for an Auto Segment pick, which has no markers", () => {
        renderPanel({
            selection: { source: "autoSegment", pixels: 4200, fraction: 0.0015, markers: null, method: "Higra" },
        });
        expect(screen.getByText("Selection")).toBeInTheDocument();
        expect(screen.queryByText("Markers")).not.toBeInTheDocument();
    });

    it("calls back when the layer is created", () => {
        const onCreateLayer = vi.fn();
        renderPanel({ selection: markerSelection, onCreateLayer });
        screen.getByText("Create layer").click();
        expect(onCreateLayer).toHaveBeenCalledOnce();
    });
});

describe("RightSidebar — three layers, one being edited", () => {
    const layers = [
        makeLayer("Red panel", "#C2452D"),
        makeLayer("Ladder field", "#215C7E"),
        makeLayer("Upper band", "#2E7256", { source: { method: "Higra", origin: "markers", marks: 5 } }),
    ];

    it("shows the active layer's provenance, pigment and intensity, expanded inline under its own row", () => {
        renderPanel({ layers, activeLayerId: "Upper band" });

        // Once, not twice: the name lives on the row itself now, the
        // per-layer editor expands directly under it instead of repeating
        // the name in a separate section above (the two-panel split this
        // accordion replaced).
        expect(screen.getAllByText("Upper band")).toHaveLength(1);
        expect(screen.getByText("Higra · 5 marks")).toBeInTheDocument();
        expect(screen.getByText("Pigment")).toBeInTheDocument();
        expect(screen.getByText("74%")).toBeInTheDocument();

        // The Layers block carries the count in its heading row.
        expect(screen.getByText("Layers")).toBeInTheDocument();
        expect(screen.getByText("3")).toBeInTheDocument();
    });

    it("keeps every layer's editor collapsed when no layer is active", () => {
        renderPanel({ layers, activeLayerId: null });
        expect(screen.getByText("Layers")).toBeInTheDocument();
        expect(screen.queryByText("Pigment")).not.toBeInTheDocument();
    });

    it("renames a layer via double-click, Enter to commit", () => {
        const onRenameLayer = vi.fn();
        renderPanel({ layers, activeLayerId: "Upper band", onRenameLayer });

        fireEvent.doubleClick(screen.getAllByText("Upper band")[0]);
        const input = screen.getByDisplayValue("Upper band");
        fireEvent.change(input, { target: { value: "Sky" } });
        fireEvent.keyDown(input, { key: "Enter" });

        expect(onRenameLayer).toHaveBeenCalledWith("Upper band", "Sky");
    });
});
