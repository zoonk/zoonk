import { CHALLENGE_STATUSES, type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { EXAM_DAY_CHECKLIST } from "@zoonk/core/checkpoints/weekly-challenge-rules";
import { examAreaColorKeySchema } from "@zoonk/core/exams/exam-area-colors";
import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import { studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import { BRAIN_POWER_BONUS } from "@zoonk/core/sessions/brain-power";
import { BuddyGlasses } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  checkpointEndedWithoutQuestionsSchema,
  checkpointKindSchema,
  checkpointPhaseSchema,
  weeklyActivitySchema,
} from "./checkpoint-evidence";
import { mockLeftOutSchema } from "./mock-left-out";
import { logicalDateSchema, studyBlockDetailResponseSchema } from "./study-sessions";
import { mockWrittenPartsSchema } from "./weekly-challenge";

const unknownSizeSchema = z.int().min(0).nullable();

const rewardSchema = z
  .object({
    badge: z
      .boolean()
      .meta({
        description:
          'Whether the duel offers a "Trap hunter" badge. For a passed duel, false means this block did not claim the fight prize',
      }),
    brainPower: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "The advertised prize. In a checkpoint response for a won duel, the block's stored earnings, including answers and excluding the full meal bonus",
        examples: [
          BRAIN_POWER_BONUS.weeklyChallenge,
          BRAIN_POWER_BONUS.phaseBoss,
          BRAIN_POWER_BONUS.finalBoss,
        ],
      }),
    glasses: z
      .enum(BuddyGlasses)
      .exclude(["round"])
      .nullable()
      .meta({
        description:
          "Glasses advertised for a first milestone. Aviator glasses are earned for finishing the first weekly Trickster fight, win or loss. A finished legacy weekly quiz also qualifies. Star glasses and the monocle require a win",
      }),
    phaseComplete: z.boolean(),
  })
  .meta({
    description:
      "Checkpoint rewards. A duel's Brain Power bonus and badge are awarded on the first win. Legacy weekly quizzes and mocks award Brain Power on completion",
    id: "CheckpointReward",
  });

const checkpointResultSchema = z.object({
  correct: z.number().int().min(0),
  passed: z.boolean(),
  total: z.number().int().min(0),
});

export const checkpointResponseSchema = z
  .object({
    answeredQuestions: studyBlockDetailResponseSchema.shape.answeredQuestions,
    blockId: uuidSchema(),
    checklist: z
      .array(z.enum(EXAM_DAY_CHECKLIST))
      .meta({ description: "Before a mock: keys to rehearse exam day, ticked off on the device" }),
    endedWithoutQuestions: checkpointEndedWithoutQuestionsSchema,
    kind: checkpointKindSchema,
    mock: z.boolean().meta({ description: "An exam's weekly mock, in the exam's conditions" }),
    nextPhase: checkpointPhaseSchema
      .nullable()
      .meta({ description: "The phase after this one, which a lost boss never locks" }),
    passMark: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Right answers needed to win. A duel ends as soon as the learner reaches the mark or can no longer reach it. Legacy quizzes ask every question.",
      }),
    phase: checkpointPhaseSchema.nullable(),
    planItemId: uuidSchema()
      .nullable()
      .meta({ description: "The plan item it plays: its challenge, before and on its day" }),
    questions: studyBlockDetailResponseSchema.shape.questions,
    reinforcementLessons: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Actual available lessons for this duel's misses, selected by the rematch scheduler; 0 before any misses or when none are available",
      }),
    rematch: z.boolean().meta({ description: "A boss lost on an earlier day, back again" }),
    result: checkpointResultSchema
      .extend({
        wins: z
          .number()
          .int()
          .positive()
          .optional()
          .meta({
            description: "Lifetime challenge wins reached when this duel earned its win receipt",
          }),
      })
      .nullable()
      .meta({ description: "How it went, once every question was answered and it finished" }),
    retry: z
      .enum(["open", "passed", "tomorrow"])
      .nullable()
      .meta({
        description:
          "A boss that wasn't won, as things stand now: a new try tomorrow (it finished today), open (back in the plan) or passed (a later try won)",
      }),
    reward: rewardSchema,
    sessionId: uuidSchema(),
    status: studyBlockSchema.shape.status,
    timeLimitMinutes: z.number().int().min(0).nullable(),
    title: z.string().nullable(),
    trueFalseLabels: trueFalseLabelsSchema,
    weeklyActivity: weeklyActivitySchema.optional(),
  })
  .meta({ id: "Checkpoint" });

export const checkpointMoveResponseSchema = z
  .object({
    changeId: uuidSchema()
      .nullable()
      .meta({ description: "The plan change to undo it with; null before the plan is built" }),
    date: z.iso.date().meta({ description: "The learner-local day it moved to: the next Monday" }),
  })
  .meta({ id: "CheckpointMove" });

export const challengeResponseSchema = z
  .object({
    access: z
      .enum(["open", "plusRequired", "preparing"])
      .describe("A scheduled mock is preparing until every question is available."),
    blockId: uuidSchema()
      .nullable()
      .meta({
        description: "Today's block for it, or the last one it was played in; null before its day",
      }),
    call: z
      .object({
        characterName: z.string().optional(),
        goals: z
          .array(
            z.object({
              description: z
                .string()
                .meta({ description: "Why or how, in the learner's language" }),
              label: z.string().meta({ description: "What to get across, in `targetLanguage`" }),
            }),
          )
          .nullable()
          .meta({ description: "What to get across; null until the unit's call is written" }),
        level: z.enum(CEFR_LEVELS).meta({ description: "The level the learner speaks at now" }),
        minutes: z.number().int().min(0).meta({ description: "Minutes of talk" }),
        targetLanguage: z.string().meta({ description: "The language the call is in" }),
        title: z
          .string()
          .nullable()
          .meta({ description: "The call's name; null until the unit's call is written" }),
      })
      .nullable()
      .meta({
        description:
          "A language goal's phase or final boss: the unit's live call, which asks no questions (`questions` is 0). Free learners see the same call with `locked` true. A language goal's weekly challenge is a live call on the learner's current unit too, when its day was built for a Plus learner who speaks at A2 or above; it has no pass mark (`passMark` is null) and finishing it completes it. Null for every other challenge",
      }),
    canMove: z
      .boolean()
      .meta({
        description: '"Move to Monday": the weekly challenge before it starts, from today on',
      }),
    date: logicalDateSchema
      .nullable()
      .meta({
        description:
          "A reached phase challenge's next capable day when it is upcoming, from the same estimate the Plan shows. Null before its preceding lessons finish or when today's day holds it. Weekly challenges and mocks keep their real calendar date.",
      }),
    estimatedMinutes: unknownSizeSchema.meta({
      description:
        "Estimated completion time from the learner's pace, capped at the mock's clock; minutes otherwise, null while its size is unknown. A mock's real time limit, as the plan funds it, is `minutes`.",
    }),
    examName: z.string().nullable(),
    fullLength: z
      .boolean()
      .meta({
        description:
          "A mock the length of the real exam; a short one is half of it. False outside mocks",
      }),
    goalId: uuidSchema(),
    kind: checkpointKindSchema,
    leftOut: mockLeftOutSchema,
    locked: z
      .boolean()
      .meta({
        description:
          "The learner needs Plus to start this challenge. Its content and completed feedback remain visible; an unfinished challenge has `status` `plusRequired`. After Plus lapses, a language call the learner opened today keeps `locked` false and its own `status`, while later calls lock. Starting rechecks the subscription",
      }),
    minutes: unknownSizeSchema.meta({
      description:
        "A mock's clock; otherwise about how long a checkpoint takes; null while its size is unknown",
    }),
    mock: z.boolean().meta({ description: "An exam's weekly mock, in the exam's conditions" }),
    netScored: z.boolean().meta({ description: "Wrong answers cost points (see `wrongPenalty`)" }),
    number: z.number().int().min(1).nullable().meta({ description: '"Mock exam 3"' }),
    passMark: unknownSizeSchema.meta({
      description:
        "Right answers needed to win a duel, or goals needed to pass a phase call. Null while unknown or inapplicable.",
    }),
    phase: checkpointPhaseSchema.nullable(),
    planItemId: uuidSchema(),
    questions: unknownSizeSchema.meta({
      description: "Null while unknown; 0 for a call or a checkpoint with nothing to ask yet",
    }),
    recordings: unknownSizeSchema.meta({
      description:
        "Recordings a listening boss asks about, each played as in the exam; null for a saved recording offer while its recordings aren't picked yet, 0 for text or unknown kind",
    }),
    reinforcementLessons: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Actual available lessons for the last lost duel's misses, selected by the rematch scheduler; 0 before a loss or when none are available",
      }),
    rematch: z.boolean().meta({ description: "A boss lost on an earlier day, back again" }),
    result: checkpointResultSchema
      .nullable()
      .meta({
        description:
          "How a boss's last finished try went, so a won one shows its result instead of a new duel; null before its first try and for the weekly challenge",
      }),
    reward: rewardSchema,
    sections: z.array(
      z.object({
        colorKey: examAreaColorKeySchema.nullable(),
        index: z.number().int().min(0),
        minutes: z.number().int().min(0),
        name: z.string().nullable(),
        questions: z.number().int().min(0),
        tools: z
          .string()
          .nullable()
          .meta({ description: "What may be used or is given in it, in the learner's language" }),
      }),
    ),
    startTime: z
      .string()
      .nullable()
      .meta({ description: 'When the real exam starts, "HH:MM" in timeZone' }),
    status: z
      .enum(CHALLENGE_STATUSES)
      .meta({
        description:
          "upcoming before its preceding lessons finish, while a reached phase challenge with an established offer waits for a day with room, or before a weekly challenge or mock's calendar date; ready or started when offered; tried after a loss today; done once won; plusRequired while locked; waiting when reached but its offer is not yet established, or while its goal is paused. queued is retained for older clients and is never returned",
      }),
    timeZone: z.string().nullable(),
    title: z.string(),
    today: logicalDateSchema.meta({ description: "The learner's today, to say when it is" }),
    topics: z
      .array(
        z.object({
          name: z.string(),
          subject: z
            .string()
            .nullable()
            .meta({ description: "Its subject's short name; null for a goal of one subject" }),
        }),
      )
      .meta({
        description:
          "What its questions ask about, in plan order: once its block is built, the topics of the questions it asks; before that, the topics its saved offer keeps. Empty without saved topics, for a mock, which lists its sections, and a language goal's call",
      }),
    waitReason: studyBlockSchema.shape.waitReason.meta({
      description:
        "Why it waits in today's day, the saved session or, before that session is built, the day Today plans: earlier lessons (`lessons`) are still pending or active. The `challenge` enum value is retained for older clients and is never returned. Read it only when `status` is `ready` or `started`. Starting it then answers 409 `EARLIER_FIRST` with the same `details.reason`, unless a 402 (Plus required) or 403 (today's study time is used up) refusal comes first. Completed or skipped work releases it. Null when nothing before it waits",
    }),
    weeklyActivity: weeklyActivitySchema.optional(),
    written: mockWrittenPartsSchema,
    wrongPenalty: z
      .number()
      .min(0)
      .max(1)
      .meta({
        description:
          "The share of a right answer each wrong one takes away (1: a wrong answer cancels a right one); 0 when wrong answers cost nothing",
      }),
  })
  .meta({ id: "Challenge" }) satisfies z.ZodType<ChallengeView>;
