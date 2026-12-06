import { type GoalKind, type StudySessionBlock } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { logError } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { asStoredJson } from "../_utils/stored-json";
import { writingBlockSchema, writingPacingSchema } from "../exams/essays/writing-contract";
import { type PlayableSpokenAnswerStep } from "../lesson-player/playable-lesson";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import { MISTAKE_DRILL_KINDS } from "../mistakes/mistake-drills";
import { type MistakeLessonReplay } from "../mistakes/mistake-replay";
import { WEEKLY_ACTIVITIES } from "./brain-power";
import { CAPSULE_FORMATS } from "./capsules";
import { completionStorySchema } from "./completion-story-contract";
import { mockIdentitySchema, returningLessonSchema } from "./day-block";
import { studyMapRefSchema } from "./map-review-contract";
import { missionSchema } from "./mission-contract";
import { savedMissionKindsSchema } from "./missions/catalog";
import { storyFactsSchema } from "./story-facts";

const capsuleSchema = z.object({
  format: z.enum(CAPSULE_FORMATS),
  itemIds: z.array(z.string()),
  /** The lesson that taught the capsule's ideas, or `skill:<id>` for a skill without one. */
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

export const unitCallBlockSchema = z.object({
  chapterId: uuidSchema(),
  characterName: z.string().optional(),
  minutes: z.int().positive(),
  scenarioTitle: z.string().optional(),
});

const checkpointSchema = z.object({
  /** A weekly challenge built as a live call, decided when its day was built. */
  call: z.literal(true).optional(),
  callLevel: z.enum(CEFR_LEVELS).optional(),
  callRegion: z.string().optional(),
  chapterId: uuidSchema().optional(),
  kind: z.enum(["boss", "finalBoss", "weekly"]),
  /** Weekly Big Challenges of exam goals are mock exams: they feed the estimated score. */
  mock: z.boolean(),
  mockIdentity: mockIdentitySchema.optional(),
  mockQuestions: z.number().int().nonnegative().optional(),
  passMark: z.number().int(),
  phase: z.number().int().nullable(),
  /** A boss lost on an earlier day, back after reinforcement lessons. */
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
  /** Its one answer, spoken or listened, once given. */
  attemptId: uuidSchema().optional(),
  /** The lesson's speaking screen as the learner met it, with its listening version (a `SayItLesson`). */
  lesson: z.json().refine(isSpokenLesson),
  /** The questions it takes the place of; they stay in the block, so apps that can't show it ask them. */
  replacesItemIds: z.array(z.string()).min(1),
  skillId: z.string(),
  /** A sentence the learner missed saying, or one on a skill due today. */
  source: z.enum(["missed", "due"]),
});

/** Freeze question ids at build time so revisits ask the same questions. */
const blockPayloadSchema = z.object({
  /** A put-off phase challenge: the day's order keeps it behind the lessons. */
  afterLessons: z.boolean().default(false),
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
  creditedMinutes: z.number().nonnegative().optional(),
  deferredLessonsCount: z.number().int().nonnegative().default(0),
  drills: z.array(drillSchema).default([]),
  /** The retained locked calls whose freed time this once-only entitlement replacement filled. */
  entitlementReplacementFor: z.array(uuidSchema()).default([]),
  /** Extra study earns capped Brain Power. */
  extra: z.boolean().default(false),
  /** Stands in for a missing mock as preparation's test in real conditions. */
  fullReview: z.boolean().default(false),
  itemIds: z.array(z.string()).default([]),
  lessonRedoId: z.string().optional(),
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
      fullMealPaid: z.boolean(),
      glasses: z.array(z.string()).optional(),
      story: z
        .object({
          bonus: z.object({ amount: z.int().nonnegative(), paid: z.boolean() }),
          completed: savedMissionKindsSchema,
          offered: z.array(missionSchema),
        })
        .optional(),
    })
    .nullable()
    .default(null),
  mistakeIds: z.array(z.string()).default([]),
  mockPreparationReview: z.literal(true).optional(),
  /** Wrong answers cancel right ones and blanks are allowed; swipe capsules score net separately. */
  netScored: z.boolean().default(false),
  patternId: uuidSchema().nullable().default(null),
  /** Unsettled placement questions lead the first week's sessions. */
  placementItemIds: z.array(z.string()).default([]),
  placementRecheckItemIds: z.array(z.string()).optional(),
  planItemId: z.string().nullable().default(null),
  planItemKey: z.string().nullable().default(null),
  /** Retain the subject when re-planning removes the original plan item. */
  planSkillId: z.string().nullable().default(null),
  /** Content's "Review" of the goal's fading and due skills, so a second tap finds it. */
  refresh: z.boolean().default(false),
  /** A short lesson before a boss rematch, on the skills the lost duel missed. */
  reinforcement: z.boolean().default(false),
  replacedOnlyLesson: z.literal(true).optional(),
  returning: returningLessonSchema.nullable().default(null),
  /** A conversation-focused learner's sentence to say out loud, decided when the block was built. */
  sayIt: sayItSchema.optional(),
  settledBySkip: z.literal(true).optional(),
  /** Lays out its questions' options in an order of its own. Unset on blocks made before that, whose answers point into the stored order. */
  shufflesOptions: z.literal(true).optional(),
  skillIds: z.array(z.string()).default([]),
  skipRevision: uuidSchema().optional(),
  skippedAt: z.iso.datetime().optional(),
  story: completionStorySchema.optional(),
  storyFacts: storyFactsSchema.optional(),
  /** Focused time survives switching blocks; only the most recently opened clock runs. */
  timing: z
    .object({
      activeAt: z.iso.datetime().nullable(),
      clock: z
        .object({ id: uuidSchema(), runId: uuidSchema(), sequence: z.int().nonnegative() })
        .nullable()
        .optional(),
      elapsedMs: z.number().nonnegative(),
      /** Focus already credited by a lesson run before its block's separate settlement. */
      recordedMs: z.number().nonnegative().optional(),
    })
    .nullable()
    .default(null),
  title: z.string().nullable().default(null),
  /** A practice block's topics as its plan names them, most asked first: what its row says it practises. */
  topics: z.array(z.string()).default([]),
  /** Mistakes a run served today that couldn't be checked (no model grade left): served, never answered. */
  uncheckedMistakeIds: z.array(z.string()).default([]),
  /** Nothing is due; use weak studied topics rather than leaving the day empty. */
  weakest: z.boolean().default(false),
  writing: writingBlockSchema.optional(),
  writingLessonId: uuidSchema().optional(),
  writingPacing: writingPacingSchema.shape.source.optional(),
  writingPlacement: z.boolean().optional(),
});

export type BlockPayload = z.infer<typeof blockPayloadSchema>;
export type BlockCapsule = z.infer<typeof capsuleSchema>;
export type BlockCheckpoint = z.infer<typeof checkpointSchema>;
export type BlockSayIt = z.infer<typeof sayItSchema>;

export function isLearnerSkipped(block: { status: string; payload?: unknown }): boolean {
  return (
    block.status === "skipped" &&
    readBlockPayload({ payload: block.payload ?? {} }).skippedAt !== undefined
  );
}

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

export function hasWritingProgress({ writing }: BlockPayload): boolean {
  return Boolean(writing?.admissionId || writing?.draft);
}

const EMPTY_BLOCK_PAYLOAD: BlockPayload = blockPayloadSchema.parse({});

export function toBlockPayload(fields: Partial<BlockPayload>): BlockPayload {
  return { ...EMPTY_BLOCK_PAYLOAD, shufflesOptions: true, ...fields };
}

/** Logs invalid stored payloads and returns an empty payload rather than interrupting the day. */
export function readBlockPayload(
  block: Pick<StudySessionBlock, "payload"> & { id?: string },
): BlockPayload {
  const parsed = blockPayloadSchema.safeParse(block.payload);

  if (!parsed.success) {
    logError(
      `Study block ${block.id ?? "(unstarted)"} has a payload that doesn't match its schema.`,
      parsed.error,
    );

    return EMPTY_BLOCK_PAYLOAD;
  }

  return parsed.data;
}

/** Only core writes a say-it, always from a `SayItLesson`. */
export function readSayItLesson(sayIt: BlockSayIt): SayItLesson {
  return sayItLessonSchema.parse(sayIt.lesson);
}

export function toStoredSayItLesson(lesson: SayItLesson): BlockSayIt["lesson"] {
  return z.json().parse(asStoredJson(lesson));
}

export function getBlockItemIds(payload: BlockPayload): string[] {
  return [
    ...payload.placementItemIds,
    ...payload.capsules.flatMap((capsule) => capsule.itemIds),
    ...payload.drills.flatMap((drill) => drill.itemIds),
    ...payload.itemIds,
  ];
}
