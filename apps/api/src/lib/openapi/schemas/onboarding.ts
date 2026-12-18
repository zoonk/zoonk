import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { playableLessonSchema, tutorSuggestionsSchema } from "./library-lessons";

export const explanationResponseSchema = z
  .object({
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run writing the explanation, followed live at `GET /v1/generations/{generationId}/events`; null until it starts",
      }),
    goFurther: z.object({
      course: z
        .object({
          brandSlug: z.string(),
          chapterCount: z.int(),
          courseSlug: z.string(),
          description: z.string().nullable(),
          id: uuidSchema().meta({
            description: "Starts a plan from this course: `POST /v1/courses/{courseId}/goals`",
          }),
          title: z.string(),
        })
        .nullable()
        .meta({ description: "The subject's Overview course" }),
      questions: z.array(z.string()).meta({ description: "Related quick questions" }),
    }),
    goalId: uuidSchema(),
    hasStudyGoal: z
      .boolean()
      .meta({
        description:
          "Whether the learner has a goal with a plan besides quick explanations: they go back to Today after this one. Without one, Today has nothing to plan (`GET /v1/today` answers `NO_ACTIVE_GOAL`), so the next step is asking another question",
      }),
    lesson: playableLessonSchema
      .extend({ tutorSuggestions: tutorSuggestionsSchema })
      .nullable()
      .meta({
        description:
          "The story screens and the check, without the summary; null while being written",
      }),
    outline: z
      .array(z.string())
      .meta({ description: "The story screens' titles, in order; empty while being written" }),
    question: z.string(),
    recap: z
      .array(z.string())
      .meta({ description: '"Now you know": the summary, one idea per line' }),
    status: z
      .enum(["declined", "preparing", "ready"])
      .meta({
        description:
          "`preparing` while it's being written, then `ready`. `declined` when the question asks for something that could hurt the learner or others, gambling or ways to cheat: nothing is written for it, and asking again changes nothing",
      }),
    title: z.string(),
  })
  .meta({ id: "Explanation" });

export const onboardingQuerySchema = z
  .object({
    tailor: z
      .enum(["true", "false"])
      .optional()
      .meta({
        description:
          "`true` returns every setup step still ahead, also once the learner started the goal's first lesson. Otherwise `steps` is only the plan from then on",
      }),
  })
  .strict()
  .meta({ id: "OnboardingQuery" });

export { pathOnboardingViewSchema as onboardingResponseSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
