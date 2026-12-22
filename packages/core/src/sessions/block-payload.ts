import { type GoalKind, type StudySessionBlock } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { writingBlockSchema, writingPacingSchema } from "../exams/essays/writing-contract";
import { type PlayableSpokenAnswerStep } from "../lesson-player/playable-lesson";
import { playFieldsSchema, playedSetSchema } from "../library/instruments/play-contract";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import { MISTAKE_DRILL_KINDS } from "../mistakes/mistake-drills";
import { type MistakeLessonReplay } from "../mistakes/mistake-replay";
import { focusTimingSchema } from "../player/contracts/completion-duration";
import { longTaskSchema, mockIdentitySchema, returningLessonSchema } from "./block-identity";
import { WEEKLY_ACTIVITIES } from "./brain-power";
import { CAPSULE_FORMATS, MAX_LIGHT_MATCH_PAIRS } from "./capsules";
import { completionStorySchema } from "./completion-story-contract";
import { studyMapRefSchema } from "./map-review-contract";
import { missionSchema } from "./mission-contract";
import { savedMissionKindsSchema } from "./missions/catalog";
import { storyFactsSchema } from "./story-facts";

const capsuleSchema = z.object({
  format: z.enum(CAPSULE_FORMATS),
  itemIds: z.array(z.string()),
  /** The lesson that taught the capsule's ideas, or `skill:<id>` for a skill without one and for a claim to confirm. */
  key: z.string(),
  lessonId: z.string().nullable(),
  skillIds: z.array(z.string()),
  title: z.string(),
});

/** A missing drill kind means a plain retry, as does "timed" from blocks saved when drills had a clock. */
const drillSchema = z.object({
  itemIds: z.array(z.string()),
  kind: z
    .enum([...MISTAKE_DRILL_KINDS, "timed"])
    .default("retry")
    .transform((kind) => (kind === "timed" ? "retry" : kind)),
  lessonId: z.string().nullable().default(null),
  mistakeId: z.string(),
});

/** A lesson's own screen asked as a choice, kept in the block because no bank item holds it. */
const lessonQuestionSchema = z.object({
  explanation: z.string().nullable(),
  id: uuidSchema(),
  language: z.string(),
  options: z.array(z.object({ isCorrect: z.boolean(), text: z.string() })).min(2),
  question: z.string(),
  skillId: uuidSchema(),
  /** What the screen asks and answers as its lesson stores it, so the notebook brings a miss back as that screen. Null when the question asks about only part of it. */
  source: z
    .object({
      correctAnswer: z.string(),
      format: z.enum(["fillBlank", "listening", "reading", "translation"]),
      question: z.string(),
    })
    .nullable(),
  stepId: uuidSchema(),
});

export const unitCallBlockSchema = z.object({
  chapterId: uuidSchema(),
  characterName: z.string().optional(),
  minutes: z.int().positive(),
  scenarioTitle: z.string().optional(),
});

const checkpointSchema = z.object({
  /** A `weekly` challenge played as a live call: a language unit's call, or an older plan's weekly call. */
  call: z.literal(true).optional(),
  callLevel: z.enum(CEFR_LEVELS).optional(),
  callRegion: z.string().optional(),
  chapterId: uuidSchema().optional(),
  kind: z.enum(["boss", "finalBoss", "weekly"]),
  /** A mock of the exam, which feeds the estimated score. */
  mock: z.boolean(),
  mockIdentity: mockIdentitySchema.optional(),
  mockQuestions: z.number().int().nonnegative().optional(),
  passMark: z.number().int(),
  rematch: z.boolean().default(false),
  timeLimitMinutes: z.number().int().nullable(),
  unitCall: unitCallBlockSchema.optional(),
  weeklyActivity: z.enum(WEEKLY_ACTIVITIES).optional(),
  written: z.literal(true).optional(),
});

export type SayItLesson = Omit<MistakeLessonReplay, "step"> & { step: PlayableSpokenAnswerStep };

function isSpokenLesson(value: unknown): boolean {
  return isJsonObject(value) && isJsonObject(value.step) && value.step.kind === "spokenAnswer";
}

const sayItLessonSchema = z.custom<SayItLesson>(isSpokenLesson);

const sayItSchema = z.object({
  attemptId: uuidSchema().optional(),
  lesson: z.json().refine(isSpokenLesson),
  /** The questions it takes the place of; they stay in the block, so apps that can't show it ask them. */
  replacesItemIds: z.array(z.string()).min(1),
  skillId: z.string(),
  source: z.enum(["missed", "due"]),
});

/** A story the release before this one saved as it was switched off reads as none, so its block still opens. */
function orNone<Story>(schema: z.ZodType<Story>) {
  return z
    .unknown()
    .transform((value): Story | undefined => schema.safeParse(value).data)
    .optional();
}

/** Freeze question ids at build time so revisits ask the same questions. */
const blockPayloadSchema = z.object({
  /** A chapter's "Practice now": the area it practices, so a second tap finds it. */
  areaId: z.string().nullable().default(null),
  /** The areas most of a practice block asks about, at most two: what its row is named after. */
  areas: z.array(z.string()).default([]),
  capsules: z.array(capsuleSchema).default([]),
  /** A chapter whose next lesson isn't written yet: it's generated just in time. */
  chapterId: z.string().nullable().default(null),
  checkpoint: checkpointSchema.nullable().default(null),
  /** A started question block ended without a verdict because none of its questions remained. */
  checkpointAbandoned: z.boolean().default(false),
  /** Question identities survive content deletion while a checkpoint is still being played. */
  checkpointAnswers: z
    .array(z.object({ attemptId: uuidSchema(), itemId: uuidSchema() }))
    .default([]),
  /** The goal's one Review of its local day: mistakes first, then the claims to confirm, then the skills due. */
  daily: z.literal(true).optional(),
  drills: z.array(drillSchema).default([]),
  /** Extra study earns capped Brain Power. */
  extra: z.boolean().default(false),
  /** Stands in for a missing mock as preparation's test in real conditions. */
  fullReview: z.boolean().default(false),
  itemIds: z.array(z.string()).default([]),
  lessonQuestions: z.array(lessonQuestionSchema).optional(),
  lessonRedoId: z.string().optional(),
  longTask: longTaskSchema.optional(),
  maps: z.array(studyMapRefSchema).nullable().default(null),
  /** The paid completion's evidence survives retries without rescoring its answers. */
  milestoneReward: z
    .object({ bossWon: z.boolean(), brainPower: brainPowerRewardSchema })
    .nullable()
    .default(null),
  /** Retain the earned mission moment so retries and redraws return the same result. */
  missionResult: z
    .object({
      completed: savedMissionKindsSchema,
      story: z
        .object({ completed: savedMissionKindsSchema, offered: z.array(missionSchema) })
        .optional(),
    })
    .nullable()
    .default(null),
  mistakeIds: z.array(z.string()).default([]),
  mockPreparationReview: z.literal(true).optional(),
  /** Wrong answers cancel right ones and blanks are allowed; swipe capsules score net separately. */
  netScored: z.boolean().default(false),
  /** Counts only the answers it recorded, as a fight does: it may ask again what its session already answered. */
  ownsAnswers: z.literal(true).optional(),
  patternId: uuidSchema().nullable().default(null),
  planItemId: z.string().nullable().default(null),
  planItemKey: z.string().nullable().default(null),
  /** Retain the subject when re-planning removes the original plan item. */
  planSkillId: z.string().nullable().default(null),
  /** An instrument course's practice, Review or stage end: one set in place of questions, and what was heard once it's played. */
  play: z.object({ fields: playFieldsSchema, played: playedSetSchema.nullable() }).optional(),
  /** Content's "Review" of the goal's fading and due skills, so a second tap finds it. */
  refresh: z.boolean().default(false),
  /** A short lesson before a boss rematch, on the skills the lost duel missed. */
  reinforcement: z.boolean().default(false),
  replacedOnlyLesson: z.literal(true).optional(),
  returning: returningLessonSchema.nullable().default(null),
  sayIt: sayItSchema.optional(),
  separatesMatches: z.literal(true).optional(),
  settledBySkip: z.literal(true).optional(),
  /** Lays out its questions' options in an order of its own. Unset on blocks made before that, whose answers point into the stored order. */
  shufflesOptions: z.literal(true).optional(),
  skillIds: z.array(z.string()).default([]),
  skipRevision: uuidSchema().optional(),
  skippedAt: z.iso.datetime().optional(),
  sortsOptions: z.literal(true).optional(),
  story: orNone(completionStorySchema),
  storyFacts: orNone(storyFactsSchema),
  /** Focused time survives switching blocks; only the most recently opened clock runs. */
  timing: focusTimingSchema.nullable().default(null),
  title: z.string().nullable().default(null),
  /** A practice block's topics as its plan names them, most asked first: what its row says it practises. */
  topics: z.array(z.string()).default([]),
  /** Mistakes a run served today that couldn't be checked (no model grade left): served, never answered. */
  uncheckedMistakeIds: z.array(z.string()).default([]),
  /** Nothing is due; use weak studied topics rather than leaving the day empty. */
  weakest: z.boolean().default(false),
  wordBoard: z
    .object({
      id: uuidSchema(),
      language: z.string(),
      pairs: z
        .array(
          z.object({
            due: z.boolean(),
            left: z.string(),
            meaning: z.string(),
            reviewedAt: z.iso.datetime().nullable(),
            right: z.string(),
            stage: z.int().nonnegative(),
            wordId: uuidSchema(),
          }),
        )
        .min(3)
        .max(MAX_LIGHT_MATCH_PAIRS),
      question: z.string(),
      skillId: uuidSchema(),
    })
    .optional(),
  writing: writingBlockSchema.optional(),
  writingPacing: writingPacingSchema.shape.source.optional(),
  writingPlacement: z.boolean().optional(),
});

export type BlockPayload = z.infer<typeof blockPayloadSchema>;
export type WordBoard = NonNullable<BlockPayload["wordBoard"]>;
export type LessonQuestion = z.infer<typeof lessonQuestionSchema>;
export type BlockCapsule = z.infer<typeof capsuleSchema>;
export type BlockCheckpoint = z.infer<typeof checkpointSchema>;
export type BlockSayIt = z.infer<typeof sayItSchema>;

export function isCallCheckpoint({
  checkpoint,
  goalKind,
}: {
  checkpoint: BlockCheckpoint | null;
  goalKind: GoalKind | null | undefined;
}): boolean {
  if (!checkpoint || checkpoint.mock) {
    return false;
  }

  return checkpoint.kind === "weekly" ? checkpoint.call === true : goalKind === "language";
}

export function isMapReview(payload: Pick<BlockPayload, "maps">): boolean {
  return payload.maps !== null;
}

export function isRemedialPractice({
  mistakeIds,
  patternId,
}: Pick<BlockPayload, "mistakeIds" | "patternId">): boolean {
  return mistakeIds.length > 0 || patternId !== null;
}

/** The block's mistakes a run still has to serve today. */
export function getUnservedMistakeIds({
  mistakeIds,
  uncheckedMistakeIds,
}: Pick<BlockPayload, "mistakeIds" | "uncheckedMistakeIds">): string[] {
  return mistakeIds.filter((id) => !uncheckedMistakeIds.includes(id));
}

export function getWordBoard(payload: BlockPayload, itemId: string): WordBoard | null {
  return payload.wordBoard?.id === itemId ? payload.wordBoard : null;
}

export function getLessonQuestion(payload: BlockPayload, itemId: string): LessonQuestion | null {
  return payload.lessonQuestions?.find((question) => question.id === itemId) ?? null;
}

/** The questions the block keeps whole. Each one's id is also its answer's, which points at no bank item. */
export function getSavedQuestionIds(payload: BlockPayload): string[] {
  return [
    ...(payload.wordBoard ? [payload.wordBoard.id] : []),
    ...(payload.lessonQuestions ?? []).map((question) => question.id),
  ];
}

/** Answers are saved as shown indexes. Each block keeps the shuffle it opened with. */
export function getBlockOrder(payload: BlockPayload) {
  const shuffled = payload.sortsOptions ? "natural" : "shuffled";

  return {
    choiceOrder: payload.shufflesOptions ? shuffled : "stored",
    separatesMatches: payload.separatesMatches === true,
  } as const;
}

const EMPTY_BLOCK_PAYLOAD: BlockPayload = blockPayloadSchema.parse({});

export function toBlockPayload(fields: Partial<BlockPayload>): BlockPayload {
  return {
    ...EMPTY_BLOCK_PAYLOAD,
    separatesMatches: true,
    shufflesOptions: true,
    sortsOptions: true,
    ...fields,
  };
}

/** Reports invalid stored payloads and returns an empty payload rather than interrupting the day. */
export function readBlockPayload(
  block: Pick<StudySessionBlock, "payload"> & { id?: string },
): BlockPayload {
  const parsed = blockPayloadSchema.safeParse(block.payload);

  if (!parsed.success) {
    reportFailure("Study block payload doesn't match its schema", {
      error: parsed.error,
      ...(block.id && { tags: { "block.id": block.id } }),
    });

    return EMPTY_BLOCK_PAYLOAD;
  }

  return parsed.data;
}

/** Only core writes a say-it, always from a `SayItLesson`. */
export function readSayItLesson(sayIt: BlockSayIt): SayItLesson {
  return sayItLessonSchema.parse(sayIt.lesson);
}

/** In the order the block asks them: the day's Review leads with the learner's mistakes. */
export function getBlockItemIds(payload: BlockPayload): string[] {
  const capsules = payload.capsules.flatMap((capsule) => capsule.itemIds);
  const drills = payload.drills.flatMap((drill) => drill.itemIds);

  return [
    ...(payload.daily ? [...drills, ...capsules] : [...capsules, ...drills]),
    ...payload.itemIds,
  ];
}
