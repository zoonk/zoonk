import { LENS_FORMS } from "@zoonk/ai/tasks/profile/lens-catalog";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import { exploreActivitySchema } from "../library/activities/activity-templates";
import { quoteSeenSchema } from "../plans/plan-decision-contract";
import { pathChangeViewSchema } from "../plans/plan-path-view-contract";

export const tutorFigureSchema = z
  .object({
    content: exploreActivitySchema
      .nullable()
      .meta({
        description:
          "The drawing as an explored activity, which the lesson players draw; null until it's drawn and has passed the lessons' checks",
      }),
    form: z.enum(LENS_FORMS).meta({ description: "The form it's drawn in" }),
    id: uuidSchema(),
    status: z
      .enum(["drawing", "ready", "failed"])
      .meta({
        description:
          "`drawing` while it's made and checked; `failed` when no drawing passed the checks, and the answer goes on without one",
      }),
  })
  .strict()
  .meta({ id: "TutorFigure" });

export type TutorFigureView = z.infer<typeof tutorFigureSchema>;

const TEACHING_CHANGE_REACH = ["screen", "lessons", "plan"] as const;

export const teachingChangeSchema = z
  .object({
    canApply: z
      .boolean()
      .meta({
        description:
          "Whether Apply can be answered now: false while the screen's drawing in the new form is still being drawn and checked",
      }),
    forms: z
      .array(z.enum(LENS_FORMS))
      .meta({ description: "The forms the learner's sentence asks their lessons to lead with" }),
    id: uuidSchema(),
    reach: z
      .array(z.enum(TEACHING_CHANGE_REACH))
      .meta({
        description:
          "What applying it changes: `screen`, the screen asked from, drawn in the new form (the question's `figure`); `lessons`, the goal's next lessons; `plan`, the question's `planChange`, applied with it",
      }),
    status: z
      .enum(["proposed", "applied", "undone"])
      .meta({
        description:
          "`applied` once the learner applied it, which keeps their sentence; `undone` after they took it back, which removes the sentence again and offers Apply again",
      }),
    text: z
      .string()
      .meta({ description: "The learner's sentence, as they wrote it, that applying it keeps" }),
  })
  .strict()
  .meta({ id: "TeachingChange" });

export type TeachingChangeView = z.infer<typeof teachingChangeSchema>;

export const teachingChangeDecisionInputSchema = z
  .object({
    quote: quoteSeenSchema.meta({
      description:
        "With a `plan` reach: the plan change's `quote` as the learner saw it, applied only when it's still current; ignored otherwise",
    }),
    status: z
      .enum(["applied", "undone"])
      .meta({
        description:
          "Apply a proposed or undone change (its plan change too), or undo an applied one (its plan change too, which then waits on this change's Apply again)",
      }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "TeachingChangeDecisionInput" });

export type TeachingChangeDecision = z.infer<typeof teachingChangeDecisionInputSchema>;

export const teachingChangeAnswerSchema = z
  .object({
    change: teachingChangeSchema,
    figure: tutorFigureSchema.nullable(),
    planChange: pathChangeViewSchema
      .nullable()
      .meta({ description: "The plan change it answered with it; null without one" }),
  })
  .meta({ id: "TeachingChangeDecision" });

export type TeachingChangeAnswerView = z.infer<typeof teachingChangeAnswerSchema>;

/** Streamed after the answer's words, as `data-teaching-change` and `data-figure` parts. */
export const LESSON_QUESTION_TEACHING_CHANGE_PART = "data-teaching-change";

export const LESSON_QUESTION_FIGURE_PART = "data-figure";
