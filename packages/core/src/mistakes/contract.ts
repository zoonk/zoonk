import { type MistakeCause } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_EXAM_QUESTIONS } from "../exams/mocks/mock-structure";
import { answerTimeZoneSchema, itemAnswerInputSchema } from "../learner/contract";
import { lessonStepAnswerSchema, lessonStepCheckInputSchema } from "../lesson-player/contract";
import { practiceDraftSchema } from "../lesson-player/lesson-place-contract";
import { studyAnswerInputSchema } from "../sessions/contract";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

export const mistakeAvailabilitySchema = z.object({
  ready: z
    .number()
    .int()
    .min(0)
    .meta({
      description:
        "How many open mistakes with practice material the next practice round asks: all of them, up to a round's ten questions, less the new questions it asks first on a rule they share",
    }),
  resume: z.boolean().meta({ description: "An unfinished practice round exists in this scope" }),
});

export type MistakeAvailability = z.infer<typeof mistakeAvailabilitySchema>;

export const mistakeListInputSchema = z
  .object({
    cause: z.enum(["gap", "misread", "trap", "time", "guess"] satisfies MistakeCause[]).optional(),
    goalId: uuidSchema()
      .optional()
      .meta({
        description: "Only this goal's mistakes: on its skills, in its calls, or on no goal's",
      }),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    offset: z.coerce.number().int().min(0).default(0),
    skillId: uuidSchema().optional(),
    status: z.enum(["open", "fixed", "unavailable"]).optional(),
    timeZone: answerTimeZoneSchema,
  })
  .strict();

export type MistakeListInput = z.infer<typeof mistakeListInputSchema>;

const practiceScopeMessage = { message: "Choose one practice scope" };

function hasOnePracticeScope({
  blockId,
  mockId,
  skillId,
}: {
  blockId?: string;
  mockId?: string;
  skillId?: string;
}) {
  return [blockId, mockId, skillId].filter(Boolean).length <= 1;
}

export const mistakePracticeInputSchema = z
  .object({
    blockId: uuidSchema().optional().meta({ description: "The day block with frozen mistake IDs" }),
    goalId: uuidSchema()
      .optional()
      .meta({
        description:
          "Only this goal's mistakes: on its skills, in its calls, or on no goal's. A block's or a mock's run follows its own goal and ignores this.",
      }),
    includeAllFormats: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    mockId: uuidSchema()
      .optional()
      .meta({ description: "An owned finished mock. Its saved goal scopes the run." }),
    resumePractice: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional()
      .describe("Include the last submitted activity until its result is acknowledged"),
    skillId: uuidSchema()
      .optional()
      .meta({ description: "Only this topic's mistakes (a mistake's `skill`), within the goal's" }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .refine(hasOnePracticeScope, practiceScopeMessage);

export const mistakeIdeasInputSchema = z
  .object({ ...mistakePracticeInputSchema.shape })
  .strict()
  .omit({ includeAllFormats: true, resumePractice: true })
  .extend({ mistakeId: uuidSchema(), roundId: uuidSchema() })
  .refine(hasOnePracticeScope, practiceScopeMessage)
  .meta({ id: "MistakeIdeasInput" });

export const mistakePlaceInputSchema = z
  .object({
    ...mistakeIdeasInputSchema.shape,
    draft: practiceDraftSchema
      .nullable()
      .describe(
        "Unsubmitted work on the current notebook exercise, or null after continuing from its result",
      ),
  })
  .strict()
  .refine(hasOnePracticeScope, practiceScopeMessage)
  .meta({ id: "MistakePlaceInput" });
export type MistakePlaceInput = z.infer<typeof mistakePlaceInputSchema>;

export const mistakePracticeProgressSchema = z
  .object({
    answerId: uuidSchema().nullable(),
    disputed: z.boolean(),
    fixed: z.int().nonnegative(),
    verdict: z.enum(["read", "right", "wrong"]),
  })
  .meta({ id: "MistakePracticeProgress" });

export type MistakePracticeProgress = z.infer<typeof mistakePracticeProgressSchema>;

export type MistakePracticeInput = z.infer<typeof mistakePracticeInputSchema>;

/** Normal notebook runs are short, while a mock run can hold all of its questions. */
export const MAX_PRACTICE_ANSWERS = 50;

const mistakePracticeAnswerCommon = z
  .object({
    attemptId: uuidSchema()
      .optional()
      .describe("Your id for this answer: sent again with it (a retry), it's recorded once"),
    run: z
      .object({
        answerIds: z
          .array(uuidSchema())
          .max(MAX_EXAM_QUESTIONS - 1)
          .meta({ description: "The run's earlier answers, as their answers returned them" }),
        blockId: mistakePracticeInputSchema.shape.blockId,
        goalId: uuidSchema()
          .optional()
          .meta({
            description:
              "The goal the run practiced. A mock's or a block's run follows its own goal and ignores this.",
          }),
        mockId: mistakePracticeInputSchema.shape.mockId,
        roundId: uuidSchema().optional(),
        skillId: mistakePracticeInputSchema.shape.skillId,
      })
      .strict()
      .refine(hasOnePracticeScope, practiceScopeMessage)
      .optional()
      .meta({
        description:
          "The run this answer is part of. The answer then counts the run toward today, as finishing it with every answer so far does, so a run left halfway still counts without a finish after each answer",
      }),
    timeZone: answerTimeZoneSchema,
  })
  .strict();

const MAX_SHOWING_LENGTH = 128;

export const mistakePracticeAnswerInputSchema = z
  .union([
    studyAnswerInputSchema
      .extend({
        ...mistakePracticeAnswerCommon.shape,
        showing: z
          .string()
          .min(1)
          .max(MAX_SHOWING_LENGTH)
          .meta({
            description:
              "The practice entry's `showing`, sent back as it came: the answer is graded in the order that entry showed",
          }),
      })
      .strict(),
    itemAnswerInputSchema
      .omit({ answer: true, itemId: true })
      .extend({
        ...mistakePracticeAnswerCommon.shape,
        answer: z.union([lessonStepAnswerSchema, z.object({ dontKnow: z.literal(true) }).strict()]),
        attemptId: uuidSchema(),
        practiceRetry: z
          .boolean()
          .optional()
          .describe(
            "Replace the work on this round's open practice result without recording another answer.",
          ),
        stepId: uuidSchema(),
        usedHelp: lessonStepCheckInputSchema.shape.usedHelp,
      })
      .strict(),
  ])
  .meta({ id: "MistakePracticeAnswerInput" });

export type MistakePracticeAnswerInput = z.infer<typeof mistakePracticeAnswerInputSchema>;

export const mistakePracticeFinishInputSchema = z
  .object({
    answerIds: z
      .array(uuidSchema())
      .max(MAX_EXAM_QUESTIONS)
      .meta({
        description:
          "Every answer given in the run so far, as their answers returned them. Finish after each answer so a run left halfway still counts; each finish adds only the new answers to the same run",
      }),
    blockId: mistakePracticeInputSchema.shape.blockId,
    ended: z
      .boolean()
      .optional()
      .meta({ description: "True once, when the learner reached the end or stopped early" }),
    goalId: uuidSchema()
      .optional()
      .meta({
        description:
          "The goal the run practiced. A mock's or a block's run follows its own goal and ignores this.",
      }),
    includeAllFormats: z
      .boolean()
      .optional()
      .meta({ description: "Match the practice run's format filter" }),
    mockId: mistakePracticeInputSchema.shape.mockId,
    roundId: uuidSchema().optional(),
    skillId: mistakePracticeInputSchema.shape.skillId,
    timeZone: answerTimeZoneSchema,
    unplayableMistakeIds: z
      .array(uuidSchema())
      .max(MAX_EXAM_QUESTIONS)
      .optional()
      .meta({
        description:
          "In a practice block, mistakes this app version can't show, left out of the run. The block counts them as served so it can finish; they stay open and aren't answers",
      }),
  })
  .strict()
  .refine(hasOnePracticeScope, practiceScopeMessage)
  .refine(
    ({ answerIds, blockId, roundId }) => answerIds.length > 0 || Boolean(blockId || roundId),
    { error: "Send at least one answer or a practice block", path: ["answerIds"] },
  )
  .meta({ id: "MistakePracticeFinishInput" });

export type MistakePracticeFinishInput = z.infer<typeof mistakePracticeFinishInputSchema>;
