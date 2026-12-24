import { mistakeRuleSchema } from "@zoonk/core/language/patterns/pattern-contract";
import { practiceDraftSchema } from "@zoonk/core/lesson-player/lesson-place-contract";
import { activityAnswerSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import {
  mistakeAvailabilitySchema,
  mistakeListInputSchema,
  mistakePracticeProgressSchema,
} from "@zoonk/core/mistakes/contract";
import { mistakeSnapshotSchema } from "@zoonk/core/mistakes/mistake-snapshot";
import { mistakePracticeFeedbackSchema as feedbackSchema } from "@zoonk/core/mistakes/practice-feedback";
import {
  activityBrainPowerSchema,
  activityMissionsShape,
} from "@zoonk/core/sessions/completion-contract";
import { completionStorySchema } from "@zoonk/core/sessions/completion-story-contract";
import { progressCelebrationShape } from "@zoonk/core/sessions/progress-celebration";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { CourseLevel, MistakeCause, MistakeStatus } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { paginationSchema } from "./common";
import { playableStepSchema } from "./library-lessons";
import { mistakeDrillSchema } from "./mistake-drill";
import { studyBlockQuestionSchema } from "./study-block-question";

const mistakeCauseSchema = z
  .enum(MistakeCause)
  .meta({
    description: "Content gap, misread, trap, ran out of time or guessed",
    id: "MistakeCause",
  });

const mistakeStatusSchema = z.enum(MistakeStatus).meta({ id: "MistakeStatus" });

const lessonReferenceSchema = z.object({ id: uuidSchema(), title: z.string() });

export const mistakeLessonSchema = lessonReferenceSchema.meta({ id: "MistakeLesson" });

export const lessonReplaySchema = z.object({
  language: z.string(),
  lessonId: uuidSchema(),
  level: z.enum(CourseLevel),
  step: playableStepSchema,
  targetLanguage: z.string().nullable(),
});

const mistakeSchema = z
  .object({
    cause: mistakeCauseSchema
      .nullable()
      .meta({ description: "Null while the cause is being named" }),
    createdAt: z.iso.datetime(),
    fixedAt: z.iso.datetime().nullable(),
    id: uuidSchema(),
    itemId: uuidSchema().nullable(),
    lesson: lessonReferenceSchema
      .nullable()
      .meta({
        description:
          "The original lesson, or a lesson on the same skill, at the time the notebook was read. Null when there is no existing lesson. POST /v1/me/mistakes/{mistakeId}/lesson also works when this field is null.",
      }),
    practiceAvailable: z.boolean().meta({ description: "Open and has usable practice material" }),
    skill: z
      .object({ id: uuidSchema(), name: z.string() })
      .nullable()
      .meta({
        description:
          'Its topic: the skill missed, or the practice call it was said in. "Practice this topic" is `GET /me/mistake-practice` with its id as `skillId`',
      }),
    snapshot: mistakeSnapshotSchema,
    status: mistakeStatusSchema,
  })
  .meta({ id: "Mistake" });

export const mistakeListQuerySchema = mistakeListInputSchema
  .omit({ offset: true })
  .extend({
    cursor: z.string().optional().meta({ description: "Opaque cursor returned in nextCursor" }),
  })
  .meta({ id: "MistakeListQuery" });

export const mistakeListResponseSchema = z
  .object({
    availability: mistakeAvailabilitySchema,
    counts: z.object({
      byCause: z.object({
        gap: z.int().min(0),
        guess: z.int().min(0),
        misread: z.int().min(0),
        time: z.int().min(0),
        trap: z.int().min(0),
        unsorted: z.int().min(0),
      }),
      fixed: z.int().min(0),
      open: z.int().min(0),
      unavailable: z.int().min(0),
    }),
    data: z.array(mistakeSchema),
    pagination: paginationSchema,
    rules: z
      .array(mistakeRuleSchema)
      .meta({
        description:
          "What several of these mistakes have in common, newest first, with the mistakes under each. Mistake practice teaches a rule and asks new questions on it before them",
      }),
    trueFalseLabels: trueFalseLabelsSchema.meta({
      description:
        "How true-or-false answers read: the goal's exam's with `goalId`, `trueFalse` without one",
    }),
  })
  .meta({ id: "MistakeList" });

const mistakeQuestionSchema = studyBlockQuestionSchema.pick({
  context: true,
  entry: true,
  format: true,
  image: true,
  itemId: true,
  key: true,
  left: true,
  options: true,
  question: true,
  right: true,
  select: true,
  set: true,
  skillId: true,
  unit: true,
  visual: true,
});

export const mistakePracticeResponseSchema = z
  .object({
    practice: z.array(
      z.object({
        cause: mistakeCauseSchema.nullable(),
        draft: practiceDraftSchema.optional(),
        drill: mistakeDrillSchema,
        ideasFirst: z
          .boolean()
          .meta({ description: "The first recap of this lesson in this round" }),
        lesson: lessonReplaySchema.nullable(),
        mistakeId: uuidSchema(),
        questions: z
          .array(mistakeQuestionSchema)
          .meta({ description: "The question to answer: the mistake's own while it can be asked" }),
        showing: z
          .string()
          .meta({
            description:
              "The order this entry laid out its options in. Send it back unchanged with an answer to its question",
          }),
        snapshot: mistakeSnapshotSchema,
        submitted: z
          .object({ answer: activityAnswerSchema, feedback: feedbackSchema })
          .optional()
          .describe(
            "The last answered activity, already counted in progress and still on its result",
          ),
        tutorAvailable: z.boolean(),
      }),
    ),
    progress: z.array(mistakePracticeProgressSchema),
    roundId: uuidSchema(),
    trueFalseLabels: trueFalseLabelsSchema.meta({
      description:
        "How true-or-false statements are answered: the goal's exam's with `goalId`, `trueFalse` without one",
    }),
  })
  .meta({ id: "MistakePractice" });

export const mistakePracticeCompletionSchema = z
  .object({
    goalNext: goalNextSchema.optional(),
    ...progressCelebrationShape,
    brainPower: activityBrainPowerSchema,
    correct: z.int().min(0),
    hasMorePractice: z
      .boolean()
      .meta({
        description:
          "After the run ends, a playable mistake from an earlier local day remains open in its scope. Always false for day blocks.",
      }),
    ...activityMissionsShape,
    seconds: z.int().min(0).meta({ description: "Learning time the run added to today" }),
    story: completionStorySchema,
    total: z.int().min(0).meta({ description: "Answers the run counted" }),
  })
  .meta({ id: "MistakePracticeCompletion" });

export { mistakePracticeFeedbackSchema } from "@zoonk/core/mistakes/practice-feedback";
