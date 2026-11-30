import { type GoalKind } from "@zoonk/db";
import { lowercaseUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type MockIdentity } from "../plans/planner/mock-identity";
import { type DayView } from "./day-view";

const MAX_PLAN_ITEM_KEY_LENGTH = 120;
const MAX_AREA_ID_LENGTH = 100;

/** An area of the goal's map: a chapter's id, or `phase:N` for skills not in a chapter yet. */
export const areaIdSchema = z.string().min(1).max(MAX_AREA_ID_LENGTH).overwrite(lowercaseUuid);

/** A scheduled mock fixes its exam day and length when the day is built. */
export const mockIdentitySchema: z.ZodType<MockIdentity> = z
  .object({ day: z.int().positive().nullable(), fullLength: z.boolean() })
  .strict();

export const returningLessonSchema = z.enum(["again", "anotherWay", "asked", "missed"]);

const checkpointRefShape = {
  kind: z.enum(["boss", "finalBoss", "weekly"]),
  phase: z.int().nullable(),
  rematch: z.boolean(),
};

export const checkpointRefSchema = z.discriminatedUnion("mock", [
  z
    .object({
      ...checkpointRefShape,
      mock: z.literal(true),
      mockIdentity: mockIdentitySchema,
      written: z.literal(true).optional(),
    })
    .strict(),
  z.object({ ...checkpointRefShape, mock: z.literal(false) }).strict(),
]);

/** A position is a delivery hint; matching uses the work's identity and flags. */
export const dayBlockRefSchema = z
  .object({
    areaId: areaIdSchema.nullable(),
    chapterId: uuidSchema().nullable(),
    checkpoint: checkpointRefSchema.nullable(),
    flags: z
      .object({
        extra: z.boolean(),
        fullReview: z.boolean(),
        mapReview: z
          .boolean()
          .optional()
          .describe("True when this reference identifies an exam-eve mind map review."),
        mistakesOnly: z.boolean(),
        mistakesPractice: z.boolean().default(false).optional(),
        mockPreparationReview: z.boolean().optional(),
        refresh: z.boolean(),
        reinforcement: z.boolean(),
        returning: returningLessonSchema.nullable().default(null).optional(),
        weakest: z.boolean(),
      })
      .strict(),
    kind: z.enum(["learn", "review", "practice", "produce", "checkpoint"]),
    lessonId: uuidSchema().nullable(),
    patternId: uuidSchema().nullable().default(null).optional(),
    planItemKey: z.string().max(MAX_PLAN_ITEM_KEY_LENGTH).nullable(),
    position: z.int().nonnegative(),
  })
  .strict();

export type DayBlockRef = z.infer<typeof dayBlockRefSchema>;
export type DayWork = Omit<DayBlockRef, "flags" | "checkpoint"> &
  DayBlockRef["flags"] & {
    checkpoint:
      | (Omit<NonNullable<DayBlockRef["checkpoint"]>, "mockIdentity" | "mock"> & {
          mock: boolean;
          mockIdentity?: MockIdentity;
        })
      | null;
  };

export const dayBlockScreenSchema = z.enum([
  "session",
  "lesson",
  "challenge",
  "essay",
  "mistakesPractice",
  "pattern",
  "unknown",
]);

export type DayBlockScreen = z.infer<typeof dayBlockScreenSchema>;

/** Unknown readiness must go through the learner's action before navigating to a player. */
function getDayBlockScreen(
  block: Pick<DayWork, "kind" | "lessonId" | "mistakesPractice" | "patternId">,
  { lessonReady }: { lessonReady: boolean | null },
): DayBlockScreen {
  if (block.mistakesPractice) {
    return "mistakesPractice";
  }

  if (block.patternId) {
    return "pattern";
  }

  if (block.kind === "learn") {
    if (lessonReady === null) {
      return "unknown";
    }

    return lessonReady && block.lessonId ? "lesson" : "session";
  }

  if (block.kind === "checkpoint") {
    return "challenge";
  }

  return block.kind === "produce" ? "essay" : "session";
}

/**
 * Where a block plays as far as a read knows its lesson: by the lesson's state when the read has it
 * (`lessonStates`), `unknown` for a lesson it didn't read, and on the session screen for a step
 * whose lesson the plan hasn't picked yet.
 */
export function getBlockScreen(
  block: Pick<DayWork, "kind" | "lessonId" | "mistakesPractice" | "patternId">,
  lessonStates?: ReadonlyMap<string, { status: string }>,
): DayBlockScreen {
  const state = block.lessonId ? lessonStates?.get(block.lessonId) : undefined;
  const lessonReady = block.lessonId && !state ? null : state?.status === "ready";

  return getDayBlockScreen(block, { lessonReady });
}

export function toDayBlockRef(
  block: DayWork & { maps?: readonly unknown[] | null; screen?: DayBlockScreen },
): DayBlockRef {
  return {
    areaId: block.areaId,
    chapterId: block.chapterId,
    checkpoint: block.checkpoint
      ? checkpointRefSchema.parse({
          kind: block.checkpoint.kind,
          mock: block.checkpoint.mock,
          ...(block.checkpoint.mock && {
            mockIdentity: block.checkpoint.mockIdentity,
            written: "written" in block.checkpoint ? block.checkpoint.written : undefined,
          }),
          phase: block.checkpoint.phase,
          rematch: block.checkpoint.rematch,
        })
      : null,
    flags: {
      extra: block.extra,
      fullReview: block.fullReview,
      ...((block.maps || block.mapReview) && { mapReview: true }),
      mistakesOnly: block.mistakesOnly,
      ...((block.mistakesPractice || block.screen === "mistakesPractice") && {
        mistakesPractice: true,
      }),
      ...(block.mockPreparationReview && { mockPreparationReview: true }),
      refresh: block.refresh,
      reinforcement: block.reinforcement,
      ...(block.returning && { returning: block.returning }),
      weakest: block.weakest,
    },
    kind: block.kind,
    lessonId: block.lessonId,
    ...(block.patternId && { patternId: block.patternId }),
    planItemKey: block.planItemKey,
    position: block.position,
  };
}

function hasSameCheckpoint(first: DayBlockRef["checkpoint"], second: DayBlockRef["checkpoint"]) {
  if (!first || !second) {
    return first === second;
  }

  return (
    first.kind === second.kind &&
    first.mock === second.mock &&
    first.phase === second.phase &&
    first.rematch === second.rematch &&
    (!first.mock ||
      (second.mock &&
        first.written === second.written &&
        first.mockIdentity.day === second.mockIdentity.day &&
        first.mockIdentity.fullLength === second.mockIdentity.fullLength))
  );
}

export function isOutsidePlanLesson({
  reinforcement,
  returning,
}: Pick<DayWork, "reinforcement" | "returning">): boolean {
  return reinforcement || Boolean(returning);
}

function hasSameDayFlags(first: DayBlockRef["flags"], second: DayBlockRef["flags"]): boolean {
  return (
    first.extra === second.extra &&
    first.fullReview === second.fullReview &&
    first.mistakesOnly === second.mistakesOnly &&
    Boolean(first.mistakesPractice) === Boolean(second.mistakesPractice) &&
    Boolean(first.mockPreparationReview) === Boolean(second.mockPreparationReview) &&
    first.refresh === second.refresh &&
    first.reinforcement === second.reinforcement &&
    first.weakest === second.weakest
  );
}

/** Older clients omit the unfamiliar reason but still know the requested lesson and position. */
function hasSameReturnReason(shown: DayBlockRef, current: DayBlockRef): boolean {
  return (
    (shown.flags.returning ?? null) === (current.flags.returning ?? null) ||
    (!shown.flags.returning &&
      current.flags.returning === "asked" &&
      shown.position === current.position)
  );
}

/** Never opens different work just because it occupies the same position after a change. */
export function isSameDayWork(
  first: DayBlockRef,
  second: DayBlockRef,
  showsMapReview = true,
): boolean {
  return (
    first.kind === second.kind &&
    first.lessonId === second.lessonId &&
    first.chapterId === second.chapterId &&
    first.areaId === second.areaId &&
    first.planItemKey === second.planItemKey &&
    (first.patternId ?? null) === (second.patternId ?? null) &&
    hasSameCheckpoint(first.checkpoint, second.checkpoint) &&
    hasSameDayFlags(first.flags, second.flags) &&
    hasSameReturnReason(first, second) &&
    (!showsMapReview || Boolean(first.flags.mapReview) === Boolean(second.flags.mapReview))
  );
}

export function resolveDayBlock<Block extends Parameters<typeof toDayBlockRef>[0]>({
  blocks,
  ref,
  showsMapReview = true,
}: {
  blocks: readonly Block[];
  ref: DayBlockRef;
  showsMapReview?: boolean;
}): { block: Block; status: "resolved" } | { status: "gone" | "ambiguous" } {
  const matches = blocks.filter((block) =>
    isSameDayWork(ref, toDayBlockRef(block), showsMapReview),
  );

  const [first, second] = matches;

  if (!first) {
    return { status: "gone" };
  }

  if (!second) {
    return { block: first, status: "resolved" };
  }

  const differsByMapFlag =
    !showsMapReview &&
    matches.length === 2 &&
    !isSameDayWork(toDayBlockRef(first), toDayBlockRef(second));

  const atPosition = differsByMapFlag && matches.find((block) => block.position === ref.position);

  return atPosition ? { block: atPosition, status: "resolved" } : { status: "ambiguous" };
}

/** Read-only link for an unstarted saved language call; returns null when Continue must resume through a POST. */
export function findNextCall({
  goalKind,
  session,
}: {
  goalKind: GoalKind;
  session: DayView;
}): { blockId: string; sessionId: string } | null {
  if (goalKind !== "language" || session.status === "unstarted" || !session.current) {
    return null;
  }

  const block = session.blocks.find((candidate) => candidate.id === session.nextBlockId);
  const checkpoint = block?.checkpoint;

  if (
    block?.status !== "pending" ||
    !checkpoint ||
    checkpoint.mock ||
    checkpoint.kind === "weekly" ||
    block.waitReason
  ) {
    return null;
  }

  return { blockId: block.id, sessionId: session.id };
}

/** A written lesson Today can show as startable is a prefetched link; the player's start admits its block. */
export function isLessonLink({
  block,
  current,
  saved,
}: {
  block: Pick<
    DayView["blocks"][number],
    "kind" | "lessonId" | "screen" | "status" | "waitReason"
  > & { id?: string };
  current: boolean;
  saved: boolean;
}): boolean {
  return (
    current &&
    (!saved || Boolean(block.id)) &&
    block.kind === "learn" &&
    block.screen === "lesson" &&
    Boolean(block.lessonId) &&
    (block.status === "pending" || block.status === "active") &&
    block.waitReason === null
  );
}
