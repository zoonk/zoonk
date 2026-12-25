import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { playedSetSchema } from "../instruments/play-contract";
import { namedValueSchema } from "./activity-schemas";
import { MAX_ANSWER_ITEMS, MAX_ANSWER_TEXT, fitsPractice } from "./answer-limits";
import { MAX_CODE_BYTES } from "./programs/program-languages";
import { MAX_PROGRAM_OUTPUT_LENGTH, MAX_QUERY_ROWS } from "./programs/program-limits";
import { sceneAnswerSchema } from "./scene-contract";
import { sketchAnswerSchema, sketchPhotoSchema } from "./sketch-contract";
import { MAX_DEVICE_DELAY_MS, MIN_DEVICE_DELAY_MS } from "./templates/_utils/music";

const answerTextSchema = z.string().max(MAX_ANSWER_TEXT);
const answerIdsSchema = z.array(answerTextSchema).max(MAX_ANSWER_ITEMS);
/** PostgreSQL keeps neither a null character nor half of a surrogate pair. */
const pressedTextSchema = answerTextSchema.refine(
  (text) => text.isWellFormed() && !text.includes("\u0000"),
);

const programTextSchema = z.string().max(MAX_PROGRAM_OUTPUT_LENGTH);
const cellSchema = z.union([programTextSchema, z.number(), z.null()]);

export const solverPicksSchema = z.record(answerTextSchema, answerIdsSchema);

export const activityAnswerSchema = z
  .discriminatedUnion("kind", [
    sketchAnswerSchema,
    sketchPhotoSchema,
    sceneAnswerSchema,
    z
      .object({
        kind: z.literal("assignment"),
        pairs: z.record(answerTextSchema, answerTextSchema),
      })
      .strict(),
    z.object({ kind: z.literal("choice"), optionId: answerTextSchema }).strict(),
    z
      .object({
        curve: answerTextSchema.meta({ description: "The id of the line the learner moved" }),
        direction: z.enum(["down", "left", "right", "up"]),
        kind: z.literal("curveShift"),
      })
      .strict(),
    z.object({ cells: answerIdsSchema, kind: z.literal("grid") }).strict(),
    z
      .object({
        kind: z.literal("links"),
        links: z
          .array(z.object({ from: answerTextSchema, to: answerTextSchema }).strict())
          .max(MAX_ANSWER_ITEMS),
      })
      .strict(),
    z
      .object({
        atoms: z
          .array(z.object({ element: answerTextSchema, id: answerTextSchema }).strict())
          .max(MAX_ANSWER_ITEMS),
        bonds: z
          .array(
            z
              .object({ from: answerTextSchema, order: z.number().int(), to: answerTextSchema })
              .strict(),
          )
          .max(MAX_ANSWER_ITEMS),
        kind: z.literal("molecule"),
      })
      .strict(),
    z.object({ kind: z.literal("notes"), notes: answerIdsSchema }).strict(),
    z.strictObject({
      inputs: z.array(namedValueSchema).min(1).max(MAX_ANSWER_ITEMS),
      kind: z.literal("inputs"),
    }),
    z
      .object({
        kind: z.literal("numeric"),
        operations: solverPicksSchema.optional(),
        value: z.number(),
      })
      .strict(),
    z.object({ ids: answerIdsSchema, kind: z.literal("order") }).strict(),
    z
      .object({
        kind: z.literal("output"),
        output: programTextSchema,
        runId: uuidSchema().optional(),
        source: z.string().max(MAX_CODE_BYTES).optional(),
      })
      .strict(),
    z
      .strictObject({ kind: z.literal("played"), ...playedSetSchema.shape })
      .meta({
        description:
          "A `play` set as the device heard it, worth practice credit only. No sound is ever sent",
      }),
    z.object({ kind: z.literal("pattern"), pattern: answerTextSchema }).strict(),
    z
      .object({ kind: z.literal("revealed") })
      .strict()
      .meta({
        description:
          "The learner requested a solution. Unscored on a practice, a miss on older code and SQL activities.",
      }),
    z
      .object({
        deviceDelayMs: z
          .number()
          .min(MIN_DEVICE_DELAY_MS)
          .max(MAX_DEVICE_DELAY_MS)
          .optional()
          .meta({
            description:
              "How late this device plays sound, measured once by tapping along with steady clicks; taps are graded after taking it out",
          }),
        kind: z.literal("rhythm"),
        tapTimesMs: z.array(z.number()).max(MAX_ANSWER_ITEMS),
      })
      .strict(),
    z
      .object({
        columns: answerIdsSchema,
        kind: z.literal("rows"),
        query: programTextSchema
          .optional()
          .meta({ description: "The SQL that returned these rows, when saved with the attempt." }),
        rows: z.array(z.array(cellSchema).max(MAX_ANSWER_ITEMS)).max(MAX_QUERY_ROWS),
      })
      .strict(),
    z.object({ ids: answerIdsSchema, kind: z.literal("selection") }).strict(),
    z
      .strictObject({
        kind: z.literal("turns"),
        turns: z
          .array(
            z
              .strictObject({
                id: pressedTextSchema,
                presses: z
                  .array(pressedTextSchema)
                  .max(MAX_ANSWER_ITEMS)
                  .meta({ description: "Every option, place, piece or value pressed, in order" }),
                shown: z.boolean().meta({ description: "The app did the turn for the learner" }),
              })
              .meta({ id: "PlayedTurn" }),
          )
          .max(MAX_ANSWER_ITEMS),
      })
      .refine((answer) => fitsPractice(answer))
      .meta({ description: "A practice played through its `guide`" }),
    z
      .object({
        kind: z.literal("timeline"),
        placements: z
          .array(z.object({ id: answerTextSchema, year: z.number().int() }).strict())
          .max(MAX_ANSWER_ITEMS),
      })
      .strict(),
  ])
  .meta({ id: "LessonStepAnswerActivityAnswer" });

export type ActivityAnswer = z.infer<typeof activityAnswerSchema>;

export function firstAssignments({
  links,
}: Extract<ActivityAnswer, { kind: "links" }>): Extract<ActivityAnswer, { kind: "assignment" }> {
  return {
    kind: "assignment",
    pairs: Object.fromEntries(links.toReversed().map(({ from, to }) => [from, to])),
  };
}

export function submittedControls(answer: ActivityAnswer | null) {
  if (answer?.kind !== "inputs") {
    return null;
  }

  const inputs = Object.fromEntries(answer.inputs.map(({ name, value }) => [name, value]));
  return Object.keys(inputs).length === answer.inputs.length ? inputs : null;
}
