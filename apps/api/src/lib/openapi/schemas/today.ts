import { examChoiceViewSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { examDocumentSchema } from "@zoonk/core/exams/exam-document";
import { todayFocusTestSchema } from "@zoonk/core/learner/placement/focus-test-contract";
import { mockFundingSchema } from "@zoonk/core/plans/mock-funding-contract";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { lessonGenerationStatusSchema } from "@zoonk/core/sessions/block-view-contract";
import { todayViewSchema, weekSchema } from "@zoonk/core/view-models/today/today-contract";
import { TODAY_NOTICE_KINDS } from "@zoonk/core/view-models/today/today-notice";
import { GoalKind } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { allowanceResponseSchema } from "./allowance";
import { weeklyActivitySchema } from "./checkpoint-evidence";
import { examMomentSchema } from "./exams";
import { memoryInsightSchema } from "./memory";
import { planStatusSchema } from "./preparation";
import { todayShortPlanSchema } from "./short-exam-plans";
import { studyDayResponseSchema } from "./study-day";
import { logicalDateSchema } from "./study-sessions";
import { suggestedGoalSchema } from "./suggested-goals";
import { uploadRequestSchema } from "./upload-request";

export const todayResponseSchema = z
  .object({
    allowance: allowanceResponseSchema.nullable().optional(),
    earlierWork: z
      .array(z.object({ id: uuidSchema().nullable(), title: z.string() }))
      .describe(
        "Earlier unfinished saved teaching, in plan order. Start settles it into the current plan; this list does not promise it all fits one session.",
      ),
    exam: examMomentSchema
      .nullable()
      .meta({
        description:
          'An exam goal\'s final stretch, day before, exam day or "How did it go?"; null otherwise',
      }),
    examChoice: examChoiceViewSchema
      .nullable()
      .meta({
        description:
          "One of the exam's choices the learner hasn't picked yet (ENEM's foreign language), to ask on Today until they do: the plan studies none of its options before. Pick with POST /v1/goals/{goalId}/plan/exam-choices. Null when every choice is picked or the exam has none",
      }),
    focusTest: todayFocusTestSchema
      .nullable()
      .meta({
        description:
          "Suggests the Focus test (GET /v1/goals/{goalId}/placement) for an exam goal in its first week whose time doesn't cover everything by its date and whose test hasn't started: about how long its first sitting takes. Dismiss it with PATCH /v1/goals/{goalId}/placement. Null otherwise",
      }),
    goal: z.object({
      dateEstimated: z
        .boolean()
        .meta({ description: "The date is the likely day of an exam whose notice isn't out yet" }),
      daysLeft: z
        .number()
        .int()
        .min(0)
        .nullable()
        .meta({
          description:
            "Whole days until the goal's date, 0 on the day itself; null for a goal without one and once its date passed",
        }),
      displayName: z.string(),
      examDocument: examDocumentSchema.optional(),
      id: uuidSchema(),
      kind: z.enum(GoalKind),
      targetDate: logicalDateSchema.nullable(),
      title: z.string(),
    }),
    insight: memoryInsightSchema
      .nullable()
      .meta({ description: "At most one insight from recent sessions, until it's answered" }),
    lessonStatus: z
      .record(uuidSchema(), lessonGenerationStatusSchema)
      .meta({
        description:
          "Where each lesson of the day's learn blocks stands; a stop still being written says so. Follow one with `/v1/library/lessons/{lessonId}/readiness`",
      }),
    mockFunding: mockFundingSchema
      .nullable()
      .describe(
        "Exact saved contribution explaining a lighter study day, welcome-back sessions included; null on unrelated days and the mock's own day.",
      ),
    notice: z
      .enum(TODAY_NOTICE_KINDS)
      .nullable()
      .default(null)
      .meta({
        description:
          "Today's one notice, the most pressing first: `exam` (its days and how it went), `rebuild` (new lessons the learner asked for being written, or stopped: see `rebuild`), `planChange`, `insight`, `sourceChange`, `uploadRequest`, `examChoice`, `practice` (a language goal's words to say again, from its Today view), `focusTest` or `suggestedGoal`; null when none applies",
      }),
    planChange: planChangeSchema
      .nullable()
      .meta({
        description:
          "The plan change to answer on Today, only when the learner has a say: the newest proposal waiting for an OK, or missed days of the last day that put the goal's date at risk (`behind`) until it's answered. Changes the plan makes on its own (missed days moved forward, closer estimates, test-outs, relearns) stay in the plan's `changes` and aren't Today's news. Answer it with POST /v1/goals/{goalId}/plan/changes/{changeId}",
      }),
    progress: z
      .discriminatedUnion("measure", [
        z.object({
          measure: z.literal("preparation").meta({ description: "An exam goal" }),
          status: planStatusSchema.nullable(),
          value: z.number().min(0).max(1).meta({ description: "Preparation, from 0 to 1" }),
          weekGain: z
            .number()
            .meta({
              description: "Preparation gained since the start of the learner's week (Monday)",
            }),
        }),
        z.object({
          lessons: z
            .object({
              done: z.number().int().min(0).meta({ description: "Studied or skipped as known" }),
              today: z
                .number()
                .int()
                .min(0)
                .meta({
                  description:
                    "The plan's lessons today's session still holds, each once and only while still to do (one finished in another goal's session no longer counts): what today adds to `done`",
                }),
              total: z.number().int().min(0),
            })
            .meta({ description: "The syllabus's `lessons`: its subjects in the plan, added up" }),
          measure: z.literal("lessons").meta({ description: "Any goal that isn't an exam" }),
          status: planStatusSchema.nullable(),
          value: z
            .number()
            .min(0)
            .max(1)
            .meta({ description: "Progress: `lessons.done` of `lessons.total`, from 0 to 1" }),
        }),
      ])
      .nullable()
      .meta({
        description:
          "Where the plan stands, in the goal's one measure: an exam's preparation with this week's gain, or any other goal's lessons (a language goal shows its level instead, from its Today view). Null for a quick explanation",
      }),
    rebuild: z
      .enum(["preparing", "failed"])
      .nullable()
      .default(null)
      .meta({
        description:
          "New lessons the learner asked for (another content country or audience) while they're written (`preparing`; the current ones stay playable), or `failed` when writing them stopped: retry with POST /v1/goals/{goalId}/generations. Null when none are owed",
      }),
    session: studyDayResponseSchema,
    shortPlan: todayShortPlanSchema,
    sourceChange: z
      .string()
      .nullable()
      .default(null)
      .meta({
        description:
          "The newest change to the source material the goal follows (an exam notice corrected, a source rewritten), in a sentence; null without one",
      }),
    studiedToday: z
      .boolean()
      .meta({ description: "Any study time today; a buddy never naps on a day with study" }),
    suggestedGoal: suggestedGoalSchema
      .nullable()
      .meta({
        description:
          "A course the learner was taking before goals existed, offered as another goal to plan until it's answered",
      }),
    uploadRequest: uploadRequestSchema
      .nullable()
      .default(null)
      .meta({
        description:
          "The official document or class material research couldn't read, asked of the learner until they upload it (POST /v1/uploads, then POST /v1/research with its source) or dismiss it (DELETE /v1/goals/{goalId}/upload-request); null when research needs nothing",
      }),
    userId: uuidSchema().meta({
      description:
        "The authenticated viewer who produced this response. Discard a delayed response if that learner is no longer current.",
    }),
    weeklyActivities: z
      .array(
        z
          .object({
            access: z.enum(["open", "plusRequired", "preparing"]),
            activity: weeklyActivitySchema,
            date: logicalDateSchema.nullable(),
            planItemId: uuidSchema().nullable(),
            questions: z.int().nonnegative().nullable(),
            timeLimitMinutes: z.int().nonnegative().nullable(),
            title: z.string().nullable(),
          })
          .meta({ id: "WeeklyActivityCard" }),
      )
      .optional(),
    weeklyChallenge: z
      .object({
        access: z.enum(["open", "plusRequired", "preparing"]),
        call: z
          .boolean()
          .meta({
            description:
              "A live call in the language the learner studies. The weekly conversation is available with Plus at speaking level A2 or above.",
          }),
        date: logicalDateSchema.nullable(),
        kind: z.enum(["mixed", "mock"]),
        planItemId: uuidSchema()
          .nullable()
          .meta({
            description:
              "The challenge's saved plan item, or null for selected work that remains visible without an action until Open persists it",
          }),
        questions: z
          .number()
          .int()
          .min(0)
          .nullable()
          .meta({ description: "Null while the challenge's size is unknown" }),
        timeLimitMinutes: z.number().int().min(0).nullable(),
        title: z.string().nullable().meta({ description: "Null while the challenge has no title" }),
        weeklyActivity: weeklyActivitySchema.optional(),
      })
      .nullable()
      .meta({
        description:
          "Legacy card for existing clients. Use weeklyActivities for the weekly schedule.",
      }),
  })
  .meta({ id: "Today" });

const studyWeekSchema = weekSchema
  .extend({
    days: weekSchema.shape.days.element
      .meta({ id: "TodayWeekDay" })
      .array()
      .length(DAYS_PER_WEEK)
      .meta({ ...weekSchema.shape.days.meta() }),
  })
  .meta({ ...weekSchema.meta() });

/** Today read from what comes next in the goal. */
export const todayViewResponseSchema = todayViewSchema
  .extend({
    allowance: allowanceResponseSchema
      .nullable()
      .meta({ description: "What the learner's plan has left to use" }),
    exam: todayResponseSchema.shape.exam,
    insight: memoryInsightSchema
      .nullable()
      .meta({ description: "At most one insight from recent study, until it's answered" }),
    suggestedGoal: todayResponseSchema.shape.suggestedGoal,
    uploadRequest: uploadRequestSchema
      .nullable()
      .meta({
        description:
          "The official document or class material research couldn't read, until the learner uploads or dismisses it; null when research needs nothing",
      }),
    week: studyWeekSchema,
  })
  .meta({ id: "TodayView" });

export const todayOperationResponseSchema = todayResponseSchema
  .extend(todayViewResponseSchema.pick({ missions: true, next: true, week: true }).partial().shape)
  .meta({ id: "Today" });
