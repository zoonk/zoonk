import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CarriedWorld } from "../library/simulations/situation-carry";
import { situationChoicesSchema } from "../library/simulations/situation-replay";
import { idSchema } from "../library/steps/contract/content-schemas";

const MAX_EXPLORATION_BYTES = 4096;
const MAX_KEY_LENGTH = 40;
const MAX_STEP_IDS = 100;

export const explorationValuesSchema = z
  .record(z.string().max(MAX_KEY_LENGTH), z.json())
  .refine((values) => JSON.stringify(values).length <= MAX_EXPLORATION_BYTES, {
    error: `At most ${MAX_EXPLORATION_BYTES} bytes`,
  })
  .meta({
    description:
      "What the learner last left on the screen, in the screen's own shape: a situation's `choices`, a slider's value. Never graded",
    id: "ExplorationValues",
  });

export const saveExplorationInputSchema = z
  .object({ stepId: uuidSchema(), values: explorationValuesSchema })
  .strict()
  .meta({ id: "SaveExplorationInput" });

export type SaveExplorationInput = z.infer<typeof saveExplorationInputSchema>;

export const explorationListQuerySchema = z
  .object({
    stepIds: z
      .string()
      .transform((value) => value.split(",").filter(Boolean))
      .pipe(z.array(uuidSchema()).min(1).max(MAX_STEP_IDS))
      .meta({ description: "Comma-separated step ids, such as one lesson's" }),
  })
  .strict();

const explorationSchema = z
  .object({ stepId: uuidSchema(), updatedAt: z.iso.datetime(), values: explorationValuesSchema })
  .meta({ id: "Exploration" });

export type Exploration = z.infer<typeof explorationSchema>;

export const explorationListSchema = z
  .object({ explorations: z.array(explorationSchema) })
  .meta({ id: "ExplorationList" });

export const keepSituationRunSchema = z
  .object({
    choices: situationChoicesSchema.min(1),
    stepId: uuidSchema().meta({ description: "Any `simulation` screen of the situation" }),
  })
  .strict()
  .meta({ id: "KeepSituationRunInput" });

export type KeepSituationRunInput = z.infer<typeof keepSituationRunSchema>;

export const saveSituationRuleSchema = z
  .object({
    action: idSchema,
    slot: idSchema,
    stepId: uuidSchema(),
    trigger: idSchema,
    value: z.number(),
  })
  .strict()
  .meta({ id: "SaveSituationRuleInput" });

export type SaveSituationRuleInput = z.infer<typeof saveSituationRuleSchema>;

const unitSchema = z
  .discriminatedUnion("kind", [
    z.object({ currency: z.string(), kind: z.literal("money"), minorDigits: z.int() }),
    z.object({ kind: z.literal("count") }),
    z.object({ decimals: z.int(), kind: z.literal("measure"), symbol: z.string() }),
  ])
  .meta({
    description: "Money is in whole minor units (`minorDigits` 2: 3000 is 30.00)",
    id: "SituationUnit",
  });

const worldRecordSchema = z
  .object({
    amount: z.number().meta({ description: "Added to its quantity each turn; negative takes" }),
    count: z.int().meta({ description: "Turns it runs in all" }),
    label: z.string(),
    record: idSchema,
    remaining: z.int().meta({ description: "Turns still to run" }),
    unit: unitSchema,
  })
  .meta({ id: "SituationWorldRecord" });

const worldRuleSchema = z
  .object({
    action: idSchema,
    actionLabel: z.string(),
    afterAmount: z.string().nullable(),
    beforeAction: z.string(),
    beforeTrigger: z.string(),
    slot: idSchema,
    stepId: uuidSchema(),
    trigger: idSchema,
    triggerLabel: z.string(),
    unit: unitSchema,
    value: z.number(),
  })
  .meta({
    description:
      "A rule the learner saved, as the parts of its sentence in order: beforeTrigger, triggerLabel, beforeAction, actionLabel, value, afterAmount",
    id: "SituationWorldRule",
  });

const carriedWorldSchema = z
  .object({
    pending: z.array(
      z.object({ amount: z.number(), count: z.int(), record: idSchema, remaining: z.int() }),
    ),
    values: z.record(z.string(), z.number()),
  })
  .meta({ id: "SituationCarriedWorld" });

const worldDecisionSchema = z
  .object({
    choices: situationChoicesSchema,
    keptAt: z.iso.datetime(),
    label: z.string().meta({ description: "The kept choice, as the situation names it" }),
    lessonId: uuidSchema(),
    lessonTitle: z.string().meta({ description: "The lesson's title when the choice was kept" }),
    start: carriedWorldSchema
      .nullable()
      .meta({ description: "What the lesson started from; null for the situation's seed" }),
    stepId: uuidSchema(),
    turn: z
      .string()
      .meta({ description: "The turn the choice was made in, as the situation labels it" }),
  })
  .meta({ id: "SituationWorldDecision" });

const droppedLessonSchema = z
  .object({ lessonId: uuidSchema(), lessonTitle: z.string(), stepId: uuidSchema() })
  .meta({
    description:
      "A lesson whose kept choice stopped applying when an earlier lesson of the world was replayed. It offers Replay",
    id: "SituationWorldDroppedLesson",
  });

const worldValueSchema = z
  .object({ label: z.string(), quantity: idSchema, unit: unitSchema, value: z.number() })
  .meta({ id: "SituationWorldValue" });

export const situationWorldSchema = z
  .object({
    decisions: z
      .array(worldDecisionSchema)
      .meta({
        description:
          "Newest first. Replaying a lesson replays every later one on its new result, in order",
      }),
    dropped: z.array(droppedLessonSchema),
    pending: z.array(worldRecordSchema),
    rules: z.array(worldRuleSchema),
    title: z.string(),
    values: z
      .array(worldValueSchema)
      .meta({ description: "Carried quantities, from the server's replay of the last kept run" }),
    worldId: idSchema,
  })
  .meta({ id: "SituationWorld" });

export type SituationWorld = z.infer<typeof situationWorldSchema>;
export type SituationWorldDecision = z.infer<typeof worldDecisionSchema>;
export type SituationWorldDroppedLesson = z.infer<typeof droppedLessonSchema>;
export type SituationWorldRule = z.infer<typeof worldRuleSchema>;

export function worldCarry(world: Pick<SituationWorld, "pending" | "values">): CarriedWorld {
  return {
    pending: world.pending.map(({ amount, count, record, remaining }) => ({
      amount,
      count,
      record,
      remaining,
    })),
    values: Object.fromEntries(world.values.map((item) => [item.quantity, item.value])),
  };
}

/**
 * A lesson always starts from the world as it was before its own first kept run, so keeping it
 * again (the way back, a replay) never builds on itself. A world with no kept run gives the seed.
 */
export function lessonStart(
  world: Pick<SituationWorld, "decisions" | "pending" | "values"> | null | undefined,
  lessonId: string,
): CarriedWorld | undefined {
  const own = world?.decisions.find((item) => item.lessonId === lessonId);

  if (own) {
    return own.start ?? undefined;
  }

  return world && world.decisions.length > 0 ? worldCarry(world) : undefined;
}

export const situationWorldListSchema = z
  .object({ worlds: z.array(situationWorldSchema) })
  .meta({ id: "SituationWorldList" });

export const situationWorldPathParamsSchema = z.object({ goalId: uuidSchema(), worldId: idSchema });
