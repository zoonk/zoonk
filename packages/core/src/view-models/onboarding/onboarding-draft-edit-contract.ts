import { GOAL_PURPOSES } from "@zoonk/utils/goal-purpose";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { z } from "zod";
import { countryCodeSchema } from "../../goals/country-contract";
import { goalDraftSchema, targetRegionSchema } from "../../goals/goal-contract";
import { readingScriptSchema } from "../../language/reading-script/reading-script-contract";
import { instrumentIdSchema } from "../../library/instruments/play-contract";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "./onboarding-limits";

const ONBOARDING_DRAFT_TEXT_FIELDS = [
  "institution",
  "reason",
  "role",
  "targetCourse",
  "targetPosition",
  "targetScore",
] as const;

const MAX_DRAFT_GOAL_INDEX = 9;

const draftGoalSchema = z
  .int()
  .min(0)
  .max(MAX_DRAFT_GOAL_INDEX)
  .meta({ description: "Which goal of the card, in order: 0 is the main goal" });

const draftTextSchema = z.string().trim().min(1).max(MAX_ONBOARDING_ANSWER_LENGTH);

/** Dependent fields follow edits; null dates restore exam dates, while changing the original words needs a new understanding. */
const goalEditOptions = [
  z.strictObject({
    field: z.literal("purpose"),
    goal: draftGoalSchema,
    value: z.enum(GOAL_PURPOSES),
  }),
  z
    .object({
      field: z.literal("contentCountry"),
      goal: draftGoalSchema,
      value: countryCodeSchema.nullable(),
    })
    .strict(),
  z
    .object({
      field: z.enum(["title", "displayName"]),
      goal: draftGoalSchema,
      value: goalDraftSchema.shape.title,
    })
    .strict(),
  z
    .object({
      field: z.literal("targetDate"),
      goal: draftGoalSchema,
      value: z.iso
        .date()
        .nullable()
        .meta({
          description:
            "The learner's own deadline; null brings back the exam's dates. From the day after the learner's today in the draft's `timeZone` through 3,650 days after it; a date outside either bound is refused with 422 TARGET_DATE_OUT_OF_RANGE, as POST /goals refuses it",
        }),
    })
    .strict(),
  z
    .object({
      field: z.enum(ONBOARDING_DRAFT_TEXT_FIELDS),
      goal: draftGoalSchema,
      value: draftTextSchema.nullable().meta({ description: "Null removes it" }),
    })
    .strict(),
  z
    .object({
      field: z.literal("targetRegion"),
      goal: draftGoalSchema,
      value: targetRegionSchema
        .nullable()
        .meta({ description: "One of the goal's `regionChoices`, or null for none" }),
    })
    .strict(),
  z
    .object({
      field: z.literal("instrument"),
      goal: draftGoalSchema,
      value: instrumentIdSchema.meta({
        description:
          "One of the goal's `instrumentChoices`. The goal takes its name too. Refused for a goal without them",
      }),
    })
    .strict(),
  z
    .object({
      field: z.literal("readingScript"),
      goal: draftGoalSchema,
      value: readingScriptSchema.meta({
        description:
          "The script a language goal's learner reads it in, one of `getScriptChoices` for its language. Refused for a language written one way",
      }),
    })
    .strict(),
  z
    .object({
      field: z.literal("languageFocus"),
      goal: draftGoalSchema,
      value: z
        .enum(LANGUAGE_FOCUSES)
        .meta({
          description:
            "`conversation` leans the plan toward speaking with people, `balanced` gives every skill alike. Only for a goal whose card has `languageFocus`; 422 for others",
        }),
    })
    .strict(),
] as const;

export type OnboardingDraftEdit = PathOnboardingDraftEdit;

export const pathOnboardingDraftEditSchema = z
  .discriminatedUnion("field", goalEditOptions)
  .meta({ id: "PathOnboardingDraftEdit" });

export type PathOnboardingDraftEdit = z.infer<typeof pathOnboardingDraftEditSchema>;
