import { z } from "zod";
import { labelSchema } from "../steps/contract/content-schemas";

const MAX_THINGS = 4;
const positions = z.string().regex(/^[01]{1,2}$/u);
const indices = z.array(z.int().min(0).max(3)).max(MAX_THINGS);
export const sceneAnswerSchema = z.strictObject({
  frames: z
    .array(
      z
        .strictObject({
          marked: indices,
          none: z.boolean(),
          positions,
          rejected: indices,
          round: z.int().min(0).max(2),
        })
        .meta({ id: "SceneFrame" }),
    )
    .min(1)
    .max(3),
  kind: z.literal("scene"),
});
export const sceneLayer = z
  .strictObject({ color: z.string(), path: z.string(), stroke: z.number() })
  .meta({ id: "SceneLayer" });

const drawing = z
  .strictObject({ alt: z.string(), layers: z.array(sceneLayer) })
  .meta({ id: "SceneDrawing" });
export const sceneReadings = z
  .strictObject({
    kind: z.literal("scene"),
    outcomes: z.array(
      z
        .strictObject({ correct: indices, drawings: z.array(drawing), fair: z.boolean() })
        .meta({ id: "SceneOutcome" }),
    ),
  })
  .meta({ id: "SceneReadings" });
const row = z.strictObject({
  fair: z.boolean(),
  positions,
  states: z.array(z.int().min(0).max(3)).min(2).max(MAX_THINGS),
});

const variant = z.strictObject({ causes: indices, rows: z.array(row).min(1).max(MAX_THINGS) });

const thing = z.strictObject({
  item: z.enum(["strip", "sun", "moon", "personA", "personB", "indicator"]),
  name: labelSchema,
});

const control = z.strictObject({
  kind: z.enum(["fan", "distance", "barrier", "action", "switch"]),
  label: labelSchema,
  options: z.array(labelSchema).length(2),
});

const view = z
  .strictObject({ drawings: z.array(drawing), positions, references: z.array(drawing) })
  .meta({ id: "SceneView" });

const round = z.strictObject({
  start: positions,
  variants: z.array(variant).max(MAX_THINGS),
  views: z.array(view).optional(),
});
export const sceneFields = z
  .strictObject({
    labels: z.array(z.string()).optional(),
    rounds: z.array(round).min(1).max(3),
    switches: z.array(control).min(1).max(2),
    things: z.array(thing).min(2).max(MAX_THINGS),
    timing: z.enum(["observe", "predict"]),
  })
  .meta({ id: "SceneFields" });
export const writtenSceneFields = sceneFields.omit({ labels: true }).extend({
  rounds: z
    .array(round.omit({ views: true }))
    .min(1)
    .max(3),
});
export type SceneFields = z.infer<typeof sceneFields>;
export type SceneVariant = SceneFields["rounds"][number]["variants"][number];
export type SceneRow = SceneVariant["rows"][number];
export type SceneDrawing = z.infer<typeof drawing>;
export type SceneAnswer = z.infer<typeof sceneAnswerSchema>;
