import { z } from "zod";
import { namedValueSchema } from "./activity-schemas";
import { sketchReadingsSchema } from "./sketch-contract";

export const writingFeedbackSchema = z.strictObject({
  explanation: z.string(),
  kind: z.enum(["conflict", "revision", "strength"]),
  quote: z.string(),
});

export const activityReadingsSchema = z
  .discriminatedUnion("kind", [
    sketchReadingsSchema,
    z
      .strictObject({
        inputs: z.array(namedValueSchema),
        kind: z.literal("setup"),
        maxY: z.number().optional(),
        minY: z.number().optional(),
        y: z.number(),
      })
      .meta({ id: "SetupReadings" }),
    z
      .strictObject({
        correct: z.array(z.string()),
        kind: z.literal("mapExplorer"),
        picked: z.array(z.string()),
      })
      .meta({ id: "MapRegionReadings" }),
    z.strictObject({
      feedback: writingFeedbackSchema.optional(),
      kind: z.literal("shortWriting"),
      parts: z.array(z.strictObject({ id: z.string(), text: z.string() })),
    }),
    z.strictObject({
      feedback: writingFeedbackSchema.optional(),
      kind: z.literal("speak"),
      transcript: z.string(),
    }),
  ])
  .meta({ id: "ActivityReadings" });

export type ActivityReadings = z.output<typeof activityReadingsSchema>;
