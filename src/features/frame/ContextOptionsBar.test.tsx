// src/features/frame/ContextOptionsBar.test.tsx
// Auto Segment's "By names" mode, pinned at the level a person meets it: the
// two sources of pieces are a switch, the names field only exists in its
// mode, Enter proposes (an empty field cannot), and names the detector found
// nothing for are said out loud instead of silently producing no piece.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ContextOptionsBar from "./ContextOptionsBar";

const noop = () => {};

function renderBar(over: Partial<React.ComponentProps<typeof ContextOptionsBar>> = {}) {
    return render(
        <ContextOptionsBar
            tool="autoSegment"
            radius={16}
            onRadiusChange={noop}
            hasActiveLayer={false}
            segMethod="higra"
            onSegMethodChange={noop}
            samCandidateScores={null}
            samCandidateIndex={0}
            onSamCandidateSelect={noop}
            numRegions={8}
            onNumRegionsChange={noop}
            autoSegMode="granularity"
            onAutoSegModeChange={noop}
            namesText=""
            onNamesTextChange={noop}
            onProposeNames={noop}
            namesBusy={false}
            namesMissing={[]}
            lassoWidth={12}
            onLassoWidthChange={noop}
            lassoContrast={50}
            onLassoContrastChange={noop}
            {...over}
        />
    );
}

describe("Auto Segment sources of pieces", () => {
    it("granularity shows the regions slider and no names field", () => {
        renderBar();
        expect(screen.getByText("Pieces")).toBeInTheDocument();
        expect(screen.queryByRole("textbox", { name: "Names" })).toBeNull();
        expect(screen.getByRole("button", { name: "Granularity" })).toHaveAttribute("aria-pressed", "true");
    });

    it("switching to By names asks for the mode", () => {
        const onAutoSegModeChange = vi.fn();
        renderBar({ onAutoSegModeChange });
        fireEvent.click(screen.getByRole("button", { name: "By names" }));
        expect(onAutoSegModeChange).toHaveBeenCalledWith("names");
    });

    it("By names: typing reports the text, Enter proposes", () => {
        const onNamesTextChange = vi.fn();
        const onProposeNames = vi.fn();
        renderBar({ autoSegMode: "names", namesText: "horse, wheel", onNamesTextChange, onProposeNames });
        const field = screen.getByRole("textbox", { name: "Names" });
        fireEvent.change(field, { target: { value: "horse, wheel, tram" } });
        expect(onNamesTextChange).toHaveBeenCalledWith("horse, wheel, tram");
        fireEvent.submit(field);
        expect(onProposeNames).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Pieces")).toBeNull();
    });

    it("cannot propose with an empty field or while a proposal runs", () => {
        const onProposeNames = vi.fn();
        const { rerender } = renderBar({ autoSegMode: "names", namesText: "  ", onProposeNames });
        expect(screen.getByRole("button", { name: "Propose" })).toBeDisabled();
        rerender(
            <ContextOptionsBar
                tool="autoSegment" radius={16} onRadiusChange={noop} hasActiveLayer={false}
                segMethod="higra" onSegMethodChange={noop} samCandidateScores={null}
                samCandidateIndex={0} onSamCandidateSelect={noop} numRegions={8}
                onNumRegionsChange={noop} autoSegMode="names" onAutoSegModeChange={noop}
                namesText="horse" onNamesTextChange={noop} onProposeNames={onProposeNames}
                namesBusy={true} namesMissing={[]} lassoWidth={12} onLassoWidthChange={noop}
                lassoContrast={50} onLassoContrastChange={noop}
            />
        );
        expect(screen.getByRole("button", { name: "Propose" })).toBeDisabled();
        fireEvent.submit(screen.getByRole("textbox", { name: "Names" }));
        expect(onProposeNames).not.toHaveBeenCalled();
    });

    it("names that found nothing are reported", () => {
        renderBar({ autoSegMode: "names", namesText: "horse, unicorn", namesMissing: ["unicorn"] });
        expect(screen.getAllByText(/Not found: unicorn/).length).toBeGreaterThan(0);
    });

    it("a long missing list shortens but still names names", () => {
        // The first real list (Pizzicagnolo) missed 5 of 14 names and the
        // hint fell through to a sentence that named none of them.
        const missing = ["tram", "cart", "barrel", "lamp", "awning"];
        renderBar({ autoSegMode: "names", namesText: "x", namesMissing: missing });
        expect(screen.getAllByText("Not found: tram, cart +3").length).toBeGreaterThan(0);
        expect(screen.getAllByText("Not found: tram +4").length).toBeGreaterThan(0);
        expect(screen.queryByText("Some names were not found")).toBeNull();
    });
});
