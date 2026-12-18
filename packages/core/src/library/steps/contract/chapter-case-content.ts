import { challengeVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { getChapterCaseShapeIssues } from "../../simulations/chapter-case-shape";
import { CASE_METER_MAX } from "../../simulations/chapter-case-situation";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "./content-schemas";
import { MAX_OPS, operationSchema, situationNameSchema } from "./situation-parts";

const MIN_MOVES = 2;
const MAX_MOVES = 4;

export const CHAPTER_CASE_VARIANTS = ["work", "whatIf"] as const;

export const CASE_MOVE_QUALITIES = ["strong", "fair", "weak"] as const;

const messageSchema = z.object({ from: idSchema, text: explanationSchema }).strict();

const metricSchema = z
  .object({ label: labelSchema, note: optionTextSchema.optional(), value: labelSchema })
  .strict();

const panelSchema = z
  .object({
    metrics: z.array(metricSchema).min(1),
    note: optionTextSchema.optional(),
    title: optionTextSchema.optional(),
  })
  .strict();

const teamSlotSchema = z
  .object({ ai: z.boolean(), expertise: optionTextSchema, id: idSchema, role: labelSchema })
  .strict();

const meterSchema = z
  .object({
    goodWhen: z.enum(["high", "low"]),
    id: situationNameSchema,
    label: labelSchema,
    start: z.int().min(0).max(CASE_METER_MAX),
  })
  .strict()
  .describe("A quantity from 0 to 100 that moves add to; the run keeps it in that range");

const noteSchema = z
  .object({
    example: optionTextSchema.optional(),
    kind: z.enum(["good", "improve"]),
    skill: idSchema,
    text: explanationSchema,
  })
  .strict();

const moveSchema = z
  .object({
    id: idSchema,
    label: optionTextSchema,
    notes: z.array(noteSchema).describe("The debrief's notes on this move, per skill"),
    ops: z
      .array(operationSchema)
      .max(MAX_OPS)
      .describe("`add` on meters, then `goto` the next beat or `end` with an outcome"),
    quality: z.enum(CASE_MOVE_QUALITIES).describe("A path scores the mean of its moves' quality"),
    replies: z.array(messageSchema),
    timeJump: z.object({ label: labelSchema, panel: panelSchema.optional() }).strict().optional(),
  })
  .strict();

const beatSchema = z
  .object({
    id: idSchema,
    messages: z.array(messageSchema),
    moves: uniqueIdsSchema(moveSchema, { max: MAX_MOVES, min: MIN_MOVES }),
    prompt: promptSchema,
    visual: challengeVisualSchema.optional(),
  })
  .strict();

const outcomeSchema = z.object({ id: idSchema, text: explanationSchema }).strict();

const skillSchema = z
  .object({ id: idSchema, name: labelSchema, practice: explanationSchema })
  .strict();

const chapterCaseShapeSchema = z
  .object({
    beats: uniqueIdsSchema(beatSchema, { min: 1 }).describe("The first beat starts the case"),
    deadline: optionTextSchema.optional(),
    meters: uniqueIdsSchema(meterSchema, { min: 0 }),
    mission: explanationSchema,
    outcomes: uniqueIdsSchema(outcomeSchema, { min: 1 }),
    panels: z.array(panelSchema),
    setting: labelSchema,
    skills: uniqueIdsSchema(skillSchema, { min: 1 }),
    team: uniqueIdsSchema(teamSlotSchema, { min: 1 }),
    title: promptSchema,
    variant: z.enum(CHAPTER_CASE_VARIANTS),
  })
  .strict();

export type ChapterCase = z.output<typeof chapterCaseShapeSchema>;
export type ChapterCaseBeat = ChapterCase["beats"][number];
export type ChapterCaseMove = ChapterCaseBeat["moves"][number];
export type ChapterCaseOutcome = ChapterCase["outcomes"][number];
export type ChapterCaseNote = ChapterCaseMove["notes"][number];
export type ChapterCaseMeter = ChapterCase["meters"][number];
export type ChapterCaseSkill = ChapterCase["skills"][number];
export type ChapterCaseTeamSlot = ChapterCase["team"][number];
export type ChapterCasePanel = ChapterCase["panels"][number];

/**
 * A chapter's case: a team conversation decided over 2 to 4 beats, whose path is scored move by
 * move. `validateChapterCase` proves every path at publication.
 */
export const chapterCaseSchema = chapterCaseShapeSchema.superRefine((value, context) => {
  for (const issue of getChapterCaseShapeIssues(value)) {
    context.addIssue({ code: "custom", message: issue.message, path: issue.path });
  }
});

/** A chapter's case on one screen: the learner's path through it is scored and recorded. */
export const caseContentSchema = z
  .object({
    case: chapterCaseSchema,
    screen: z
      .object({ kind: z.literal("case") })
      .strict()
      .describe("Decide with the team, then see the outcome and the debrief"),
  })
  .strict();

export type CaseContent = z.output<typeof caseContentSchema>;

/** A stored row holds a chapter case: read by its screen, before parsing the whole content. */
export function holdsCase(row: { content: unknown; kind: string }): boolean {
  const { content, kind } = row;

  return (
    kind === "simulation" &&
    isJsonObject(content) &&
    isJsonObject(content.screen) &&
    content.screen.kind === "case"
  );
}
