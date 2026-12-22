import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const MAX_STROKES = 64;
export const MAX_STROKE_POINTS = 512;
export const MAX_SKETCH_POINTS = 1600;
const MAX_PATH_LENGTH = 200;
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

export const sketchUploadSchema = z
  .strictObject({ runId: uuidSchema(), stepId: uuidSchema() })
  .meta({
    description:
      "The sketch step and lesson run this photo answers. The UUID in the filename is the answer attemptId.",
    id: "SketchUpload",
  });

export type SketchUpload = z.infer<typeof sketchUploadSchema>;

export function sketchPhotoAttempt(pathname: string) {
  return uuidSchema().safeParse(pathname.split("/sketch-")[1]?.split(".")[0]).data;
}

export const sketchPhotoSchema = z
  .strictObject({
    kind: z.literal("sketchPhoto"),
    pathname: z
      .string()
      .max(MAX_PATH_LENGTH)
      .regex(/^sources\/[^/]+\/sketch-[\da-f-]{36}\.jpg$/iu),
  })
  .meta({ id: "SketchPhotoAnswer" });

export const sketchSubmissionSchema = z.discriminatedUnion("kind", [
  sketchAnswerSchema,
  sketchPhotoSchema,
]);

const sketchAssessmentSchema = z
  .strictObject({
    points: z.array(z.string()).max(2),
    right: z.boolean(),
    subject: z.enum(["drawing", "blank", "unrelated", "unreadable"]),
  })
  .meta({ id: "SketchAssessment" });

export const sketchDetailsSchema = z.strictObject({
  assessment: sketchAssessmentSchema.optional(),
  thumbnail: z
    .string()
    .optional()
    .describe("A private, metadata-free JPEG at label size, encoded in base64."),
});

export const sketchReadingsSchema = sketchAnswerSchema
  .extend(sketchDetailsSchema.shape)
  .meta({ id: "SketchReadings" });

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
