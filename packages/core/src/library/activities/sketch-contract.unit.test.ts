import { describe, expect, it } from "vitest";
import { activityAnswerSchema } from "./activity-answer-schema";
import { MAX_SKETCH_POINTS, MAX_STROKES, MAX_STROKE_POINTS } from "./sketch-contract";

const accepts = (strokes: unknown) =>
  activityAnswerSchema.safeParse({ kind: "sketch", strokes }).success;

describe("sketch submissions", () => {
  it("rejects out-of-pad ink and bounds both individual strokes and their combined size", () => {
    const point = { x: 0, y: 1 };

    expect(accepts([[point, { x: 1.01, y: 0 }]])).toBe(false);
    expect(accepts(Array.from({ length: MAX_STROKES + 1 }, () => [point, point]))).toBe(false);
    expect(accepts([Array.from({ length: MAX_STROKE_POINTS + 1 }, () => point)])).toBe(false);

    const lines = Array.from({ length: 4 }, () =>
      Array.from({ length: MAX_SKETCH_POINTS / 4 }, () => point),
    );

    expect(accepts(lines)).toBe(true);

    lines[0]?.push(point);

    expect(accepts(lines)).toBe(false);
  });
});
