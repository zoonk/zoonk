import { z } from "zod";

export const MAX_STROKES = 64;
export const MAX_STROKE_POINTS = 512;
export const MAX_SKETCH_POINTS = 1600;
const MIN_INK = 0.5;
const axis = z.number().min(0).max(1);
const point = z.strictObject({ x: axis, y: axis }).meta({ id: "SketchPoint" });
export type SketchPoint = z.infer<typeof point>;

export function pointCount(strokes: SketchPoint[][]) {
  return strokes.reduce((sum, stroke) => sum + stroke.length, 0);
}

export const sketchAnswerSchema = z
  .strictObject({
    kind: z.literal("sketch"),
    strokes: z
      .array(z.array(point).min(2).max(MAX_STROKE_POINTS))
      .max(MAX_STROKES)
      .refine((strokes) => pointCount(strokes) <= MAX_SKETCH_POINTS)
      .describe(
        "Up to 1600 points in stroke order, normalized to the square from its top left. Complete after half a side of ink in total, excluding gaps between strokes.",
      ),
  })
  .meta({ id: "SketchAnswer" });

export function inkRemaining(strokes: SketchPoint[][]) {
  let remaining = MIN_INK;

  for (const stroke of strokes) {
    for (const [index, current] of stroke.entries()) {
      const previous = stroke[index - 1];

      if (previous) {
        remaining -= Math.hypot(current.x - previous.x, current.y - previous.y);
      }
    }
  }

  return Math.max(0, remaining);
}
