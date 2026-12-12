import { describe, expect, it } from "vitest";
import { visualToPdf, visualRectToPdf, type VisualFrame } from "@/engines/pdf/core";
import { rotatedOrigin } from "@/engines/pdf/geometry";

const crop = { x: 10, y: 20, width: 200, height: 300 };
const frame = (rotation: 0 | 90 | 180 | 270): VisualFrame => ({
  crop,
  rotation,
  width: rotation % 180 ? 300 : 200,
  height: rotation % 180 ? 200 : 300,
});

describe("visualToPdf", () => {
  it("maps with crop offset at 0°", () => {
    expect(visualToPdf(frame(0), 0, 0)).toEqual({ x: 10, y: 20 });
    expect(visualToPdf(frame(0), 200, 300)).toEqual({ x: 210, y: 320 });
  });
  it("maps visual bottom-left to the correct corner for each rotation", () => {
    // Visual bottom-left of a page rotated 90° clockwise is the unrotated top-left... reversed:
    // rotating clockwise moves the unrotated bottom-right corner to the visual bottom-left.
    expect(visualToPdf(frame(90), 0, 0)).toEqual({ x: 210, y: 20 });
    expect(visualToPdf(frame(180), 0, 0)).toEqual({ x: 210, y: 320 });
    expect(visualToPdf(frame(270), 0, 0)).toEqual({ x: 10, y: 320 });
  });
  it("maps the visual top-right corner for each rotation", () => {
    expect(visualToPdf(frame(90), 300, 200)).toEqual({ x: 10, y: 320 });
    expect(visualToPdf(frame(180), 200, 300)).toEqual({ x: 10, y: 20 });
    expect(visualToPdf(frame(270), 300, 200)).toEqual({ x: 210, y: 20 });
  });
  it("maps rectangles to axis-aligned PDF boxes inside the crop", () => {
    for (const r of [0, 90, 180, 270] as const) {
      const f = frame(r);
      const box = visualRectToPdf(f, { x: 0, y: 0, width: f.width, height: f.height });
      expect(box).toEqual(crop);
    }
  });
});

describe("rotatedOrigin", () => {
  it("puts the rotated bounding box at the target", () => {
    expect(rotatedOrigin(0, 10, 20, 5, 5)).toEqual({ x: 5, y: 5 });
    expect(rotatedOrigin(90, 10, 20, 5, 5)).toEqual({ x: 5, y: 15 });
    expect(rotatedOrigin(180, 10, 20, 5, 5)).toEqual({ x: 15, y: 25 });
    expect(rotatedOrigin(270, 10, 20, 5, 5)).toEqual({ x: 25, y: 5 });
  });
});
