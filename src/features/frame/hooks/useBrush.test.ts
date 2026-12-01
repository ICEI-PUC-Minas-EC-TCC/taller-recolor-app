import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useBrush } from "./useBrush";

describe("useBrush", () => {
    it("starts with an all-zero mask sized width*height", () => {
        const { result } = renderHook(() => useBrush(4, 3));
        expect(result.current.mask.length).toBe(12);
        expect(result.current.mask.every(v => v === 0)).toBe(true);
    });

    it("paint() marks pixels within the radius (Euclidean) and leaves the rest untouched", () => {
        const { result } = renderHook(() => useBrush(10, 10));
        act(() => {
            result.current.paint(5, 5, 1, 2);
        });
        const { mask } = result.current;
        // Center hit.
        expect(mask[5 * 10 + 5]).toBe(1);
        // Just inside the radius (distance ~1.41 <= 2).
        expect(mask[4 * 10 + 4]).toBe(1);
        // Outside the radius (distance = 3 > 2).
        expect(mask[5 * 10 + 8]).toBe(0);
        // Far corner never touched.
        expect(mask[0]).toBe(0);
    });

    it("paint() with value=2 writes BG markers, distinct from FG(1)", () => {
        const { result } = renderHook(() => useBrush(5, 5));
        act(() => {
            result.current.paint(2, 2, 2, 1);
        });
        expect(result.current.mask[2 * 5 + 2]).toBe(2);
    });

    it("clamps the brush at the mask edges instead of writing out of bounds", () => {
        const { result } = renderHook(() => useBrush(5, 5));
        expect(() => act(() => result.current.paint(0, 0, 1, 8))).not.toThrow();
        // Whole 5x5 mask should be paintable when the brush overruns every edge.
        expect(result.current.mask.some(v => v === 1)).toBe(true);
    });

    it("calls onChange with the freshly painted mask, and paint() copy-on-writes (new reference, not a mutation)", () => {
        const onChange = vi.fn();
        const { result } = renderHook(() => useBrush(3, 3, onChange));
        const before = result.current.mask;
        act(() => {
            result.current.paint(1, 1, 1, 0);
        });
        expect(onChange).toHaveBeenCalledTimes(1);
        const passedMask = onChange.mock.calls[0][0] as Uint8ClampedArray;
        expect(passedMask[1 * 3 + 1]).toBe(1);
        // A new array, not the same reference paint() started from — React
        // (and onChange callers) rely on identity changing to notice the
        // update; mutating `before` in place would silently break that.
        expect(passedMask).not.toBe(before);
        expect(before.every(v => v === 0)).toBe(true);
    });

    it("clear() zeroes the mask and calls onChange", () => {
        const onChange = vi.fn();
        const { result } = renderHook(() => useBrush(3, 3, onChange));
        act(() => {
            result.current.paint(1, 1, 1, 5);
        });
        act(() => {
            result.current.clear();
        });
        expect(result.current.mask.every(v => v === 0)).toBe(true);
        expect(onChange).toHaveBeenLastCalledWith(expect.any(Uint8ClampedArray));
        const lastMask = onChange.mock.calls.at(-1)![0] as Uint8ClampedArray;
        expect(lastMask.every(v => v === 0)).toBe(true);
    });

    it("recreates an all-zero mask when width/height change", () => {
        const { result, rerender } = renderHook(
            ({ w, h }) => useBrush(w, h),
            { initialProps: { w: 4, h: 4 } }
        );
        act(() => {
            result.current.paint(2, 2, 1, 3);
        });
        expect(result.current.mask.some(v => v !== 0)).toBe(true);

        rerender({ w: 6, h: 6 });

        expect(result.current.mask.length).toBe(36);
        expect(result.current.mask.every(v => v === 0)).toBe(true);
    });
});
