import { GoalKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readerScriptFields } from "../language/reading-script/reading-script-contract";
import { goalAudienceSchema } from "./audience-contract";
import { goalCountryFieldsSchema } from "./country-contract";
import { type GoalView, regionChoiceSchema } from "./goal-contract";

const SUNDAY = 0;
const SATURDAY = 6;

export const weekdayNumberSchema = z.int().min(SUNDAY).max(SATURDAY);

const isoDateSchema = z.iso.date();

export const goalSchema = z
  .object({
    ...goalCountryFieldsSchema.shape,
    audience: goalAudienceSchema
      .nullable()
      .meta({
        description:
          "Whom a learn goal's lessons are written for, and whether that's changing; null for other goals and for a subject that isn't a field someone works in, unless its lessons were written for one",
      }),
    ...readerScriptFields,
    createdAt: z.iso.datetime(),
    dailyMinutes: z.int(),
    details: z.record(z.string(), z.unknown()).meta({ description: "What onboarding understood" }),
    displayName: z.string(),
    examBlueprintId: uuidSchema().nullable(),
    id: uuidSchema(),
    isActive: z
      .boolean()
      .meta({ description: "The goal the tabs show: the main goal, whose session comes first" }),
    kind: z.enum(GoalKind),
    language: z.string(),
    languageFlag: z
      .string()
      .nullable()
      .meta({
        description:
          "A language goal's flag, as flag-icons names it: its `targetRegion`'s when set, else its language's, as a language course's (a country's two-letter code, or a region's: `es-ct`, `gb-wls`, `arab`); null for other goals",
      }),
    plan: z
      .object({
        currentPhase: z.int().nullable(),
        endDate: isoDateSchema.nullable(),
        lessonsDone: z
          .int()
          .min(0)
          .meta({ description: "Lessons the learner studied; lessons set aside never count" }),
        lessonsTotal: z
          .int()
          .min(0)
          .meta({
            description:
              "Lessons in the plan: every one but those tested out, which are off the plan",
          }),
        phaseCount: z.int().min(0),
        ready: z.boolean().meta({ description: "False while the planner is building the plan" }),
      })
      .nullable(),
    primaryCourseId: uuidSchema().nullable(),
    prompt: z.string().meta({ description: "What the learner typed" }),
    regionChoices: z
      .array(regionChoiceSchema)
      .meta({
        description:
          "The countries a language goal can set as `targetRegion` (`PATCH /goals/{goalId}`), named in the goal's language and sorted by name; empty for other goals and languages without countries",
      }),
    status: z.enum(["active", "archived", "completed", "paused"]),
    studyDays: z
      .array(weekdayNumberSchema)
      .meta({ description: "Weekdays with study time, Sunday is 0" }),
    studyTime: z.string().nullable(),
    targetDate: isoDateSchema.nullable(),
    targetLanguage: z.string().nullable(),
    targetRegion: z
      .string()
      .nullable()
      .meta({
        description:
          "A language goal's country, a two-letter code, only when the learner asked for one. The buddy and practice calls use its variety; lessons and their audio keep the taught one's (`regionChoices[].taught`)",
      }),
    timezone: z.string().nullable(),
    title: z.string(),
  })
  .meta({ id: "Goal" }) satisfies z.ZodType<GoalView>;

export const pathGoalSchema = goalSchema
  .omit({ dailyMinutes: true, studyDays: true, studyTime: true, targetDate: true })
  .extend({
    examDate: isoDateSchema
      .nullable()
      .meta({
        description: "The date of the exam. Null for other goals or if its date is unknown",
      }),
    plan: goalSchema.shape.plan
      .unwrap()
      .omit({ endDate: true })
      .extend({
        lessonsDone: z
          .int()
          .nonnegative()
          .meta({ description: "Lessons studied or already known" }),
        lessonsTotal: z
          .int()
          .nonnegative()
          .meta({ description: "Every lesson on the current path" }),
      })
      .nullable(),
  })
  .meta({ id: "PathGoal" });
