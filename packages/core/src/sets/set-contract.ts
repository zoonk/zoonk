import { CourseLevel, GoalSetKind } from "@zoonk/db/enums";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { studyNextHoldSchema } from "../sessions/next-hold-contract";

export const stopKindSchema = z
  .enum(["lesson", "practice", "trickster", "call", "mock", "essay", "test", "review"])
  .meta({
    description:
      "`practice`: questions on what the set taught. `trickster`: the Trickster's fight. `call`: a language goal's phase call. `test`: an all-topic test, where the learner's plan has no mocks. `review`: the day's mistakes, a word match when meanings are due in a language course, a question on each topic the plan took as known that no answer has confirmed yet, and the skills due for review",
    id: "GoalStopKind",
  });

export const stopSchema = z
  .object({
    answeredShare: z
      .number()
      .min(0)
      .max(1)
      .meta({
        description:
          "How far the learner got in it, from 0 to 1: 0 until it's started, 1 once done or known",
      }),
    big: z
      .boolean()
      .meta({ description: "The Trickster's fight that ends a phase; false for every other stop" }),
    blockId: uuidSchema()
      .nullable()
      .meta({ description: "The study block that serves it. Null until it's started" }),
    canSkip: z
      .boolean()
      .meta({
        description:
          "Whether `POST /goals/{goalId}/stop-skips` accepts it. False once it's over, and for a challenge the goal needs won to finish",
      }),
    fullPaper: z
      .boolean()
      .meta({ description: "A mock with the exam's real paper and clock; false for other stops" }),
    hold: studyNextHoldSchema,
    key: z
      .string()
      .min(1)
      .meta({
        description:
          "Names the stop in the requests that start or skip it. It stays the same before and after its set opens. A review's carries its date (`review:2027-03-14`), so a request sent yesterday never reaches today's",
      }),
    kind: stopKindSchema,
    lessonId: uuidSchema().nullable(),
    minutes: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "The full length of a mock, a test or an essay, and a call's minutes. Null for every other stop, and when unknown",
      }),
    number: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "A mock's or a test's place among the ones the goal has had, from 1. Null for other stops",
      }),
    paper: z
      .object({
        canDefer: z
          .boolean()
          .describe("Whether this unstarted paper can move behind the next lesson set"),
        day: z.int().positive().nullable().describe("The exam day, null for a single-day exam"),
        requested: z
          .boolean()
          .describe("A request for this paper exists and its preparation can be followed"),
      })
      .meta({ id: "GoalStopPaper" })
      .optional(),
    planItemId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The plan item it stands for. Null for a stop the plan doesn't hold as an item",
      }),
    questions: z
      .int()
      .positive()
      .nullable()
      .meta({ description: "How many questions it asks. Null for a lesson, and when unknown" }),
    sessionId: uuidSchema()
      .nullable()
      .meta({ description: "The study session that holds `blockId`. Null until it's started" }),
    status: z
      .enum(["later", "todo", "active", "done", "skipped", "known"])
      .meta({
        description:
          "`later`: a review that opens once the goal's first lesson of the day is finished. `todo`: free to start. `active`: started and not finished. `known`: a lesson a test or a placement found the learner knows, so it was never served",
      }),
    summary: z
      .string()
      .nullable()
      .meta({ description: "What a lesson teaches, or the tasks on a written paper" }),
    title: z
      .string()
      .nullable()
      .meta({
        description:
          "A lesson's own title, or a mock's when it has one. Null when its kind names it",
      }),
    wait: z
      .enum(["writing"])
      .nullable()
      .meta({ description: "`writing`: its content is being written. Null when nothing is" }),
  })
  .meta({ id: "GoalStop" });

const goalSetSchema = z
  .object({
    id: uuidSchema().meta({
      description:
        "The same before and after starting or skipping one of its stops opens it, so a request read before it opened still names it",
    }),
    kind: z
      .enum(GoalSetKind)
      .meta({
        description:
          "`lessons`: a few lessons of one chapter or topic and the stop that closes them, or the challenges a goal has left once its lessons are over. The others hold one long task",
      }),
    stops: z
      .array(stopSchema)
      .min(1)
      .meta({ description: "In order. The day's review isn't one of them" }),
    title: z
      .string()
      .nullable()
      .meta({
        description:
          "The chapter or topic it teaches, or the phase its challenges end. Null for a long task, and for a phase with no name",
      }),
  })
  .meta({ id: "GoalSet" });

const nextLevelCourseSchema = z
  .object({
    brandSlug: z.string().meta({ description: "With `courseSlug`, the course's public page" }),
    courseId: uuidSchema(),
    courseSlug: z.string(),
    title: z.string(),
  })
  .meta({ id: "NextLevelCourse" });

export const nextLevelOfferSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        field: nextLevelCourseSchema
          .optional()
          .meta({
            description:
              "The published course covering the wider subject of a bounded learning goal",
          }),
        goalId: uuidSchema(),
        kind: z.literal("level"),
        level: z.enum(CourseLevel),
        startedGoalId: uuidSchema()
          .nullable()
          .meta({ description: "The goal that already continues this one; null before it starts" }),
        title: z.string().meta({ description: "What the next level studies" }),
      })
      .meta({
        description: "A new goal at the next level of the plan's course: `continueGoalAtNextLevel`",
        id: "NextLevelOfferLevel",
      }),
    z
      .object({
        from: z.enum(CEFR_LEVELS),
        goalId: uuidSchema(),
        kind: z.literal("aim"),
        to: z.enum(CEFR_LEVELS),
      })
      .meta({
        description: "The same language goal with a higher aim: the plan change `setAim` to `to`",
        id: "NextLevelOfferAim",
      }),
    z
      .object({
        courses: z.array(nextLevelCourseSchema),
        goalId: uuidSchema(),
        kind: z.literal("related"),
      })
      .meta({
        description: "Public courses the plan drew from, where the goal has no next level",
        id: "NextLevelOfferRelated",
      }),
  ])
  .meta({ description: "Where a finished goal can go on", id: "NextLevelOffer" });

const examLineSchema = z
  .object({
    daysLeft: z
      .int()
      .nonnegative()
      .meta({ description: "Whole days until it, in the learner's zone; 0 on the day" }),
    estimated: z
      .boolean()
      .meta({ description: "The date is the exam's likely day, not a confirmed one" }),
    name: z.string(),
  })
  .nullable()
  .meta({ description: "The goal's exam in its last 30 days; null outside them" });

const datedMockSchema = stopSchema
  .extend({
    turnId: uuidSchema().meta({
      description:
        "Names the dated mock in the requests that start, skip or move it, sent as their `setId`",
    }),
  })
  .meta({ id: "GoalDatedMockStop" })
  .nullable()
  .meta({
    description:
      "A mock exam the learner asked for on a day they named, from that day until it's taken or skipped: the exam's whole real paper, beside the set and before it. Null when none is due",
  });

export const goalNextSchema = z
  .discriminatedUnion("status", [
    z
      .object({
        datedMock: datedMockSchema,
        exam: examLineSchema,
        following: z
          .object({ lessons: z.int().positive(), title: z.string() })
          .nullable()
          .meta({
            description:
              "What the next set of lessons teaches and how many it holds. Null when no lesson follows, or the lessons that do aren't outlined",
          }),
        nextKey: z
          .string()
          .nullable()
          .meta({
            description:
              "The `key` of the stop that comes next: the dated mock's, the set's or the review's. Null while none is free to start",
          }),
        review: stopSchema
          .extend({
            afterKey: z
              .string()
              .nullable()
              .meta({
                description: "The set's stop it follows; null when it comes before all of them",
              }),
          })
          .meta({ id: "GoalReviewStop" })
          .nullable()
          .meta({
            description:
              "The goal's one review of this local day. Null when it has nothing to ask, before the goal's first finished lesson, and once it's skipped",
          }),
        set: goalSetSchema,
        status: z.literal("set"),
      })
      .meta({ id: "GoalNextSet" }),
    z
      .object({
        datedMock: datedMockSchema,
        exam: examLineSchema.optional(),
        status: z.literal("preparing"),
        writing: z
          .boolean()
          .meta({
            description:
              "Whether the next lessons are being outlined now. False when nothing outlines them until `POST /goals/{goalId}/next/preparations`",
          }),
      })
      .meta({
        description: "The goal has lessons left and the next ones aren't outlined",
        id: "GoalNextPreparing",
      }),
    z
      .object({
        datedMock: datedMockSchema,
        exam: examLineSchema.optional(),
        offer: nextLevelOfferSchema.nullable(),
        status: z.literal("finished"),
      })
      .meta({
        description: "Every lesson is studied or known and every challenge the goal needs is won",
        id: "GoalNextFinished",
      }),
  ])
  .meta({ description: "What comes next in a goal", id: "GoalNext" });

export type StopKind = z.infer<typeof stopKindSchema>;
export type GoalStop = z.infer<typeof stopSchema>;
export type GoalSetView = z.infer<typeof goalSetSchema>;
export type NextLevelOffer = z.infer<typeof nextLevelOfferSchema>;
export type GoalNext = z.infer<typeof goalNextSchema>;

/** The current stops shared by the day, its missions, and the learner summary. */
export type GoalAgenda =
  | (Pick<Extract<GoalNext, { status: "set" }>, "datedMock" | "nextKey" | "review" | "status"> & {
      set: Pick<GoalSetView, "id" | "stops">;
    })
  | { status: "finished" | "preparing" };

export type GoalNextResult =
  | { next: GoalNext; status: "ready" }
  | { status: "goalNotActive" | "notFound" | "planNotReady" | "unauthorized" };

const REVIEW_KEY_PREFIX = "review:";

/** `date` is the learner-local ISO date the review is for. */
export function getReviewKey(date: string): string {
  return `${REVIEW_KEY_PREFIX}${date}`;
}

/** The learner-local ISO date a review's key was made for, or null for any other stop's key. */
export function readReviewKeyDate(key: string): string | null {
  return key.startsWith(REVIEW_KEY_PREFIX)
    ? (z.iso.date().safeParse(key.slice(REVIEW_KEY_PREFIX.length)).data ?? null)
    : null;
}
