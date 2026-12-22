import { z } from "zod";
import { playedSetSchema } from "../instruments/play-contract";
import { idSchema } from "../steps/contract/content-schemas";
import { namedValueSchema } from "./activity-schemas";
import { sceneReadings } from "./scene-contract";
import { sketchReadingsSchema } from "./sketch-contract";

export const writingFeedbackSchema = z.strictObject({
  explanation: z.string(),
  kind: z.enum(["conflict", "revision", "strength"]),
  quote: z.string(),
});

const boardReadings = z.strictObject({
  day: z.int(),
  kind: z.literal("board"),
  limit: z.int(),
  progress: z
    .array(z.number())
    .describe("Fraction completed per card in queue order. Zero means waiting, one means done."),
  runs: z.array(
    z.strictObject({
      done: z.array(z.int()).describe("Zero-based indexes of finished cards in queue order."),
      limit: z.int(),
    }),
  ),
});

export const activityReadingsSchema = z
  .discriminatedUnion("kind", [
    sketchReadingsSchema,
    sceneReadings,
    boardReadings,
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
      found: z.array(idSchema),
      kind: z.literal("markText"),
      missed: z.array(idSchema),
      wrong: z.array(idSchema),
    }),
    z.strictObject({ kind: z.literal("play"), ...playedSetSchema.shape }),
    z.strictObject({
      amounts: z.array(namedValueSchema),
      derived: z.array(z.strictObject({ label: z.string(), value: z.number() })),
      kind: z.literal("sheet"),
      remainder: z.number(),
      total: z.number(),
      unit: z.string(),
    }),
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
