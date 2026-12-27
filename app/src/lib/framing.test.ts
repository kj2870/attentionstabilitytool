import { describe, expect, it } from "vitest";
import { faceInFrame } from "./framing";

const face = { facePresent: true, faceCenterX: 0.5, faceCenterY: 0.5, faceHeight: 0.45, headYaw: 0, headRoll: 0 };

describe("faceInFrame", () => {
  it("accepts a face that is fully in the picture, even off the ideal spot", () => {
    expect(faceInFrame(face)).toBe(true);
    expect(faceInFrame({ ...face, faceCenterX: 0.72, faceHeight: 0.2 })).toBe(true);
  });
  it("rejects no face, a cut-off face and a face far away", () => {
    expect(faceInFrame(null)).toBe(false);
    expect(faceInFrame({ ...face, facePresent: false })).toBe(false);
    expect(faceInFrame({ ...face, faceCenterY: 0.9 })).toBe(false);
    expect(faceInFrame({ ...face, faceCenterX: 0.93 })).toBe(false);
    expect(faceInFrame({ ...face, faceHeight: 0.05 })).toBe(false);
  });
});
