import { CHALLENGE_STATUSES, type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { MOCK_CHECKLIST } from "@zoonk/core/exams/mocks/mock-checklist";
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
import { studyBlockDetailResponseSchema } from "./study-sessions";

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
          "Glasses advertised for a first milestone. Aviator glasses are earned for finishing the first Trickster fight, win or loss. A finished legacy weekly quiz also qualifies. Star glasses and the monocle require a win",
      }),
    phaseComplete: z.boolean(),
  })
  .meta({
    description:
      "Checkpoint rewards. A duel's Brain Power bonus and badge are awarded on the first win. A mock, a language unit's call and an older plan's weekly quiz award Brain Power on completion",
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
      .array(z.enum(MOCK_CHECKLIST))
      .meta({ description: "Before a mock: keys to rehearse exam day, ticked off on the device" }),
    endedWithoutQuestions: checkpointEndedWithoutQuestionsSchema,
    kind: checkpointKindSchema,
    mock: z.boolean().meta({ description: "A mock of the exam, in the exam's conditions" }),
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
      .meta({
        description:
          "The plan item it plays: a phase's challenge or a language unit's call. Null for a mock, the Trickster's short fight and an older plan's weekly challenge",
      }),
    questions: studyBlockDetailResponseSchema.shape.questions,
    reinforcementLessons: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Actual available lessons for this duel's misses, selected by the rematch scheduler; 0 before any misses or when none are available",
      }),
    rematch: z.boolean().meta({ description: "A boss lost before, back again" }),
    result: checkpointResultSchema
      .extend({
        brainPower: z
          .int()
          .nonnegative()
          .optional()
          .meta({ description: "Brain Power earned on this attempt, including any win prize" }),
        prizeBrainPower: z
          .int()
          .nonnegative()
          .optional()
          .meta({
            description:
              "Win prize included in brainPower. Zero on a loss, absent on older results.",
          }),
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
      .enum(["open", "passed"])
      .nullable()
      .meta({
        description:
          "A boss that wasn't won, as things stand now: open (back in the plan, to try again now) or passed (a later try won)",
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

export const challengeResponseSchema = z
  .object({
    access: z.enum(["open", "plusRequired"]),
    blockId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The block it's under way in, or the last one it was finished in; null before it starts",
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
          "A language goal's live call, a unit's or a phase's, which asks no questions (`questions` is 0). Free learners see the same call with `locked` true. Null for every other challenge",
      }),
    goalId: uuidSchema(),
    kind: checkpointKindSchema,
    locked: z
      .boolean()
      .meta({
        description:
          "The learner needs Plus to start this challenge. Its content and completed feedback remain visible; an unfinished challenge has `status` `plusRequired`. After Plus lapses, a language call the learner opened today keeps `locked` false and its own `status`, while later calls lock. Starting rechecks the subscription",
      }),
    minutes: unknownSizeSchema.meta({
      description: "About how long it takes; null while its size is unknown",
    }),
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
    rematch: z.boolean().meta({ description: "A boss lost before, back again" }),
    result: checkpointResultSchema
      .nullable()
      .meta({
        description:
          "How a boss's last finished try went, so a won one shows its result instead of a new duel; null before its first try",
      }),
    reward: rewardSchema,
    status: z
      .enum(CHALLENGE_STATUSES)
      .meta({
        description:
          "upcoming until it's reached: a phase's challenge once the phase has no lesson left to study, a unit's call once the unit has none, or sooner while an open set holds it; ready once reached, and again after a fight that wasn't won; started while its block is under way; done once its plan item is done; plusRequired while locked",
      }),
    title: z.string(),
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
          "What its questions ask about, in plan order: once its block is built, the topics of the questions it asks; before that, the topics its saved offer keeps. Empty without saved topics and for a language goal's call",
      }),
    weeklyActivity: weeklyActivitySchema.optional(),
  })
  .meta({ id: "Challenge" }) satisfies z.ZodType<ChallengeView>;
