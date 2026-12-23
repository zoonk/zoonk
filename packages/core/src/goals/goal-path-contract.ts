import { z } from "zod";
import { isDraftReadingScript, isDraftRegion, withTargetRegion } from "./_utils/draft-language";
import {
  MAX_GOALS_AT_ONCE,
  goalCreateInputSchema,
  goalDraftFields,
  goalUpdateInputSchema,
  isInstrumentDraft,
  withoutDraftsCoreDetails,
} from "./goal-contract";

const examDate = z.iso.date().optional().meta({ description: "The day the exam takes place" });

export const pathGoalDraftSchema = goalDraftFields
  .extend({ targetDate: examDate })
  .refine((goal) => goal.kind === "exam" || goal.targetDate === undefined, {
    error: "Only exam goals have an exam date",
    path: ["targetDate"],
  })
  .refine((goal) => goal.kind !== "language" || goal.targetLanguage !== undefined, {
    error: "Language goals need a target language",
    path: ["targetLanguage"],
  })
  .refine((goal) => !goal.instrument || isInstrumentDraft(goal), {
    error: "Only a learn goal without a course can name an instrument",
    path: ["instrument"],
  })
  .refine((goal) => !goal.targetRegion || isDraftRegion(goal), {
    error: "A country must be one of a language goal's countries and agree with its tag",
    path: ["targetRegion"],
  })
  .refine((goal) => !goal.readingScript || isDraftReadingScript(goal), {
    error: "A script must be one a language goal's language is read in and agree with its tag",
    path: ["readingScript"],
  })
  .overwrite((goal) => withTargetRegion(goal))
  .meta({ id: "PathGoalDraft" });

export const pathGoalCreateInputSchema = goalCreateInputSchema
  .extend({
    goals: pathGoalDraftSchema
      .array()
      .min(1)
      .max(MAX_GOALS_AT_ONCE)
      .overwrite((drafts) => withoutDraftsCoreDetails(drafts)),
  })
  .meta({ id: "PathGoalCreateInput" });

export const pathGoalUpdateInputSchema = z
  .strictObject({
    contentCountry: goalUpdateInputSchema.shape.contentCountry,
    details: goalUpdateInputSchema.shape.details,
    displayName: goalUpdateInputSchema.shape.displayName,
    status: goalUpdateInputSchema.shape.status,
    targetDate: examDate,
    targetRegion: goalUpdateInputSchema.shape.targetRegion,
    timeZone: goalUpdateInputSchema.shape.timeZone,
    title: goalUpdateInputSchema.shape.title,
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    error: "At least one field must be provided",
  })
  .meta({ id: "PathGoalUpdateInput", override: { minProperties: 1 } });

export type PathGoalCreateInput = z.infer<typeof pathGoalCreateInputSchema>;
export type PathGoalUpdateInput = z.infer<typeof pathGoalUpdateInputSchema>;
