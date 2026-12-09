import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { pathOnboardingViewSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { goalResponseSchema } from "./goals";
import { playableLessonSchema } from "./library-lessons";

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
    status: z.enum(["preparing", "ready"]),
    title: z.string(),
  })
  .meta({ id: "Explanation" });

export const onboardingResponseSchema = pathOnboardingViewSchema
  .extend({
    ...onboardingViewSchema.pick({
      decidesWhatFollows: true,
      recommendedMinutes: true,
      startsOnRecommended: true,
      steps: true,
      timeChoices: true,
    }).shape,
    goal: goalResponseSchema,
  })
  .meta({ ...onboardingViewSchema.meta() });
