import { GoalKind } from "@zoonk/db/enums";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { examChoiceViewSchema } from "../../exams/choices/exam-choice-contract";
import { examDocumentSchema } from "../../exams/exam-document-schema";
import { todayFocusTestSchema } from "../../learner/placement/focus-test-contract";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-rules";
import { lessonGenerationStatusSchema } from "../../sessions/block-view-contract";
import { goalMissionSchema } from "../../sessions/mission-contract";
import { goalNextSchema } from "../../stops/goal-next-contract";
import { TODAY_NOTICE_KINDS } from "./today-notice";

const countSchema = z.int().nonnegative();
const shareSchema = z.number().min(0).max(1);

export const weekSchema = z
  .object({
    days: z
      .array(
        z.object({
          date: z.iso.date(),
          seconds: countSchema.meta({ description: "Time spent in activities finished that day" }),
          studied: z
            .boolean()
            .meta({
              description: "Whether the learner finished an activity that day, in any goal",
            }),
        }),
      )
      .length(DAYS_PER_WEEK)
      .meta({ description: "Monday first" }),
    daysStudied: z.int().min(0).max(DAYS_PER_WEEK),
    today: z.iso.date(),
  })
  .meta({ description: "The learner-local week that holds `today`", id: "StudyWeek" });

/** The fields core owns; the API adds the ones whose instants it serializes. */
export const todayViewSchema = z.object({
  dayEndsAt: z
    .int()
    .optional()
    .meta({ description: "The start of the next study day, in milliseconds since the epoch" }),
  examChoice: examChoiceViewSchema
    .nullable()
    .meta({
      description:
        "One of the exam's choices the learner hasn't picked yet, such as ENEM's foreign language: the plan studies none of its options before. Null when every choice is picked or the exam has none",
    }),
  focusTest: todayFocusTestSchema
    .nullable()
    .meta({
      description:
        "An exam goal's Focus test, until the goal's first block is finished, the test is started or Today's suggestion is dismissed. Null otherwise",
    }),
  goal: z.object({
    displayName: z.string(),
    examDocument: examDocumentSchema,
    id: uuidSchema(),
    kind: z.enum(GoalKind),
    title: z.string(),
  }),
  lessonStatus: z
    .record(uuidSchema(), lessonGenerationStatusSchema)
    .meta({
      description:
        "Whether each lesson of the block is written, and the one that came back, by the lesson's id",
    }),
  missions: z.array(goalMissionSchema),
  next: goalNextSchema,
  notice: z
    .enum(TODAY_NOTICE_KINDS)

    .nullable()
    .meta({ description: "The most pressing of the goal's notices; null when none applies" }),
  profileQuestion: z
    .enum(PROFILE_QUESTIONS)
    .nullable()
    .meta({
      description:
        "About you's next unanswered question, read with its options at GET /me/profile-questions and answered or skipped through the goal's onboarding answers. A skipped one isn't asked for this goal again. Only until the first stop of the open set is over, and never for a language goal; null otherwise",
    }),
  progress: z
    .discriminatedUnion("measure", [
      z.object({
        measure: z.literal("preparation").meta({ description: "An exam goal" }),
        value: shareSchema.meta({ description: "Preparation, from 0 to 1" }),
        weekGain: z
          .number()
          .meta({ description: "Preparation gained since Monday, the start of the week" }),
      }),
      z.object({
        lessons: z.object({
          done: countSchema.meta({ description: "Studied or known" }),
          total: countSchema,
        }),
        measure: z.literal("lessons").meta({ description: "Any goal that isn't an exam" }),
        value: shareSchema.meta({ description: "`lessons.done` of `lessons.total`" }),
      }),
    ])
    .nullable()
    .meta({ description: "The goal's measure. Null for a quick explanation" }),
  rebuild: z
    .enum(["preparing", "failed"])
    .nullable()
    .meta({
      description:
        "New lessons the learner asked for (another content country or audience) while they're written, or `failed` when writing them stopped. Null when none are owed",
    }),
  sourceChange: z
    .string()
    .nullable()
    .meta({
      description:
        "The newest change to the source material the goal follows, in a sentence; null without one",
    }),
  userId: uuidSchema().meta({ description: "The authenticated viewer who produced this read" }),
  week: weekSchema,
});
