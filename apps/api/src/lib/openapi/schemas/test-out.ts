import { levelTestOutLevelSchema } from "@zoonk/core/language/level-test/level-test-contract";
import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import { itemSetViewSchema } from "@zoonk/core/library/items/item-set-view";
import { onboardingMissionsSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { activityWeekBeatSchema } from "@zoonk/core/progress/studied-day-contract";
import { finishedChapterSchema } from "@zoonk/core/sessions/completion-contract";
import { progressCelebrationShape } from "@zoonk/core/sessions/progress-celebration";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { placementQuestionSchema } from "./learner";

export const nothingToSkipSchema = z
  .object({ status: z.literal("nothingToSkip") })
  .meta({
    description: "No lessons ahead are left for a test-out of this chapter or level to skip",
    id: "NothingToSkip",
  });

export const testOutQuestionSchema = z
  .intersection(
    placementQuestionSchema,
    z.object({
      set: itemSetViewSchema
        .nullable()
        .meta({
          description: "The recording or passage the question asks about; null without one",
        }),
    }),
  )
  .meta({ description: "A test-out question without its answer", id: "TestOutQuestion" });

const testOutResultSchema = z
  .object({
    answered: z
      .int()
      .min(0)
      .meta({ description: "The questions answered: fewer than `total` when stopped early" }),
    changeId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The plan change that skipped its lessons while it can still be undone through the goal's plan changes; null otherwise",
      }),
    correct: z.int().min(0),
    lessonsSkipped: z
      .int()
      .min(0)
      .meta({ description: "The lessons its plan change took out of the plan" }),
    passed: z
      .boolean()
      .meta({ description: "Whether its answers confirmed every topic it asked about" }),
    total: z.int().min(0).meta({ description: "The questions the test asked" }),
    undone: z
      .boolean()
      .meta({ description: "The learner undid the skip: its lessons are back in the plan" }),
    week: activityWeekBeatSchema.nullable(),
  })
  .meta({ id: "TestOutResult" });

export const testOutSchema = z
  .object({
    answered: z
      .int()
      .min(0)
      .meta({
        description: "Questions answered so far, in order: the next is `questions[answered]`",
      }),
    celebration: z
      .object({ ...progressCelebrationShape, finishedChapter: finishedChapterSchema })
      .nullable()
      .meta({
        description:
          "What finishing earned, on the request that finished the sitting; null on every other response",
      }),
    chapterId: uuidSchema().nullable().meta({ description: "The chapter it covers, if it does" }),
    chapterTitle: z.string().nullable().meta({ description: "That chapter's name" }),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "Set by a start whose questions are being written: follow GET /generations/{generationId}/events until `testOutQuestionsReady`, then GET the sitting",
      }),
    id: uuidSchema(),
    lessonsAhead: z
      .int()
      .min(0)
      .meta({
        description:
          "Lessons ahead in the plan that teach only the topics it asks about: confirming every topic skips them. 0 once finished",
      }),
    level: levelTestOutLevelSchema
      .nullable()
      .meta({ description: "The language level it covers, if it does" }),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .optional()
      .meta({
        description:
          "Only on the finish's response (POST …/completions): the learner's onboarding missions after it, `finished` naming those a chapter test finished. Absent on the other answers",
      }),
    questions: z
      .array(testOutQuestionSchema)
      .meta({
        description:
          "One quick choice and three low-guess questions per topic, in the order asked. Empty while being written and once finished",
      }),
    result: testOutResultSchema
      .nullable()
      .meta({ description: "Set once finished: what its answers confirmed and skipped" }),
    targetLanguage: z
      .string()
      .nullable()
      .meta({ description: "For a level, the language whose level it is" }),
    total: z.int().min(0).meta({ description: "How many questions it asks" }),
    trueFalseLabels: trueFalseLabelsSchema,
  })
  .meta({ id: "TestOut" });
