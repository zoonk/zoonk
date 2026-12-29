import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { nextLevelOfferSchema } from "../goals/next-level-offer-contract";
import { lessonIconSchema } from "../library/icons/lesson-icon-contract";
import { pathStageSchema } from "../plans/path-stage-contract";
import { studyNextHoldSchema } from "../sessions/next-hold-contract";

export const stopKindSchema = z
  .enum(["lesson", "practice", "trickster", "call", "mock", "essay", "test", "review", "mistakes"])
  .meta({
    description:
      "`practice`: a set to play, which closes an instrument course's stages. `trickster`: the Trickster's fight. `call`: a language goal's call, for a learner with Plus. `test`: an all-topic test, where the learner's plan has no mocks. `review`: a word match when meanings are due in a language course, a question on each topic the plan took as known that no answer has confirmed yet, and the skills due for review. `mistakes`: ten of the goal's own mistakes from earlier days, asked again",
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
    blockId: uuidSchema()
      .nullable()
      .meta({ description: "The study block that serves it. Null until it's started" }),
    canSkip: z
      .boolean()
      .meta({
        description:
          "Whether `POST /goals/{goalId}/stop-skips` accepts it. False once it's over, for lessons not outlined yet, and for the plan's only lesson, which it keeps",
      }),
    characterName: z
      .string()
      .nullable()
      .meta({
        description:
          "A call's: who the learner talks to, once its situation is written. Null for every other stop, and until then",
      }),
    closes: z
      .enum(["block", "stage"])
      .nullable()
      .meta({
        description:
          "`stage` for a fight, a call or a set to play. Null for every other stop. `block` is never sent",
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
          "Names the stop in the requests that start or skip it. A review's carries its date (`review:2027-03-14`), and so do the day's mistakes (`mistakes:2027-03-14`), so a request sent yesterday never reaches today's",
      }),
    kind: stopKindSchema,
    lessonId: uuidSchema().nullable(),
    line: z
      .string()
      .nullable()
      .meta({
        description:
          "What a lesson is about or a call's situation, in a sentence that makes someone want to open it. Null for every other stop, and until its lesson or its situation is written",
      }),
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
          .describe("Whether this unstarted paper can move behind the next block"),
        day: z.int().positive().nullable().describe("The exam day, null for a single-day exam"),
        requested: z
          .boolean()
          .describe("A request for this paper exists and its preparation can be followed"),
      })
      .meta({ id: "GoalStopPaper" })
      .optional(),
    picture: lessonIconSchema,
    planItemId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The plan item it stands for. Null for a stop the plan doesn't hold as an item",
      }),
    practiceKey: z
      .null()
      .meta({ deprecated: true, description: "Always null: apps built from v2.13.0 read it." }),
    questions: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "How many questions it asks. Null for a lesson, for a set played on an instrument, and until they're chosen",
      }),
    sessionId: uuidSchema()
      .nullable()
      .meta({ description: "The study session that holds `blockId`. Null until it's started" }),
    stage: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "The Trickster's fight's: the number of the stage it follows. Null for every other stop",
      }),
    status: z
      .enum(["later", "todo", "active", "done", "skipped", "known"])
      .meta({
        description:
          "`later`: a review that opens once the goal's first lesson of the day is finished. `todo`: free to start. `active`: started and not finished. `skipped`: passed over, or a fight that was lost, and still free to start. `known`: a lesson a test or a placement found the learner knows, so it was never served",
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

const studyBlockViewSchema = z
  .object({
    kind: z
      .enum(["lessons", "longTask"])
      .meta({
        description:
          "`lessons`: a stage's lessons and what follows them, if anything does. `longTask`: one mock, test or essay",
      }),
    stops: z
      .array(stopSchema)
      .min(1)
      .meta({
        description:
          "In order, the closing one last. The day's mistakes, its review and a lesson that came back aren't among them",
      }),
    subject: z
      .string()
      .nullable()
      .meta({ description: "An exam's subject, named as the plan's areas are; null otherwise" }),
    title: z
      .string()
      .nullable()
      .meta({ description: "Its stage's name, as `GET /learn` gives it. Null for a long task" }),
  })
  .meta({ id: "GoalBlock" });

export const examLineSchema = z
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

const currentStageSchema = pathStageSchema
  .nullable()
  .meta({ description: "The stage the next stop is in; null for a goal with no stages" });

const mistakesSchema = stopSchema
  .nullable()
  .meta({
    description:
      "Ten of the goal's own mistakes from earlier days, offered once each local day while at least ten can be asked. Once started it stays until it's finished or skipped, on any day. Null before the goal's first finished lesson, with fewer than ten, and for the rest of the day once finished or skipped, or once ten were practiced in the notebook",
  });

const datedMockSchema = stopSchema
  .nullable()
  .meta({
    description:
      "A mock exam the learner asked for on a day they named, from that day until it's taken or skipped: the exam's whole real paper, beside the block. Null when none is due",
  });

export const goalNextSchema = z
  .discriminatedUnion("status", [
    z
      .object({
        block: studyBlockViewSchema,
        datedMock: datedMockSchema,
        exam: examLineSchema,
        following: z
          .object({ lessons: z.int().positive(), title: z.string() })
          .nullable()
          .meta({
            description:
              "What the block after this one teaches and how many lessons it holds. Null when no lesson follows",
          }),
        mistakes: mistakesSchema,
        nextKey: z
          .string()
          .nullable()
          .meta({
            description:
              "The `key` of the stop that comes next: one under way, then the dated mock, then the day's review once it's due, then the first one to do. The day's mistakes are never it. A lesson that can't start now keeps its place and carries why in `hold` or `wait`",
          }),
        returning: stopSchema
          .nullable()
          .meta({
            description:
              "A lesson that came back: one the learner asked to redo, or a topic they keep missing taught another way. Offered beside the block, never `nextKey` and never counted",
          }),
        review: stopSchema
          .extend({
            afterKey: z
              .string()
              .nullable()
              .meta({
                description: "The block's stop it follows; null when it comes before all of them",
              }),
          })
          .meta({ id: "GoalReviewStop" })
          .nullable()
          .meta({
            description:
              "The goal's one review of this local day. Null when it has nothing to ask, before the goal's first finished lesson, and once it's skipped",
          }),
        stage: currentStageSchema,
        status: z.literal("study"),
      })
      .meta({ id: "GoalNextStudy" }),
    z
      .object({
        datedMock: datedMockSchema,
        exam: examLineSchema.optional(),
        mistakes: mistakesSchema,
        stage: currentStageSchema,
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
        fights: z
          .array(stopSchema)
          .meta({
            description:
              "The Trickster's fights the learner lost or put off, still to win, in order",
          }),
        mistakes: mistakesSchema,
        offer: nextLevelOfferSchema.nullable(),
        returning: stopSchema
          .nullable()
          .meta({ description: "A studied lesson the learner asked to go over again" }),
        status: z.literal("finished"),
      })
      .meta({ description: "Nothing on the path is left to do", id: "GoalNextFinished" }),
  ])
  .meta({ description: "What comes next in a goal", id: "GoalNext" });

export type StopKind = z.infer<typeof stopKindSchema>;
export type GoalStop = z.infer<typeof stopSchema>;
type StudyBlockView = z.infer<typeof studyBlockViewSchema>;
export type GoalNext = z.infer<typeof goalNextSchema>;

/** The current stops shared by the day, its missions, and the learner summary. */
export type GoalAgenda =
  | (Pick<
      Extract<GoalNext, { status: "study" }>,
      "datedMock" | "mistakes" | "nextKey" | "review" | "status"
    > & { block: Pick<StudyBlockView, "stops"> })
  | Pick<Extract<GoalNext, { status: "preparing" }>, "mistakes" | "status">
  | { status: "finished" };

export type GoalNextResult =
  | { next: GoalNext; status: "ready" }
  | { status: "goalNotActive" | "notFound" | "planNotReady" | "unauthorized" };
