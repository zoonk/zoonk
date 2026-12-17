import { type StudySessionBlock } from "@zoonk/db";
import { lowercaseUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

type BlockScreenWork = Pick<StudySessionBlock, "kind" | "lessonId"> & {
  mistakesPractice?: boolean;
  patternId?: string | null;
  reinforcement: boolean;
  returning: string | null;
};

const MAX_AREA_ID_LENGTH = 100;

/** An area of the goal's map: a chapter's id, or `skill:` and the topic's id before it has one. */
export const areaIdSchema = z.string().min(1).max(MAX_AREA_ID_LENGTH).overwrite(lowercaseUuid);

/** The identity of a mock paper saved in a block. */
export const mockIdentitySchema = z
  .object({ day: z.int().positive().nullable(), fullLength: z.boolean() })
  .strict();

export const longTaskSchema = z.object({
  kind: z.enum(["mock", "essay", "test"]),
  lessons: z.int().nonnegative(),
});

export type LongTask = z.infer<typeof longTaskSchema>;
export type LongTaskKind = LongTask["kind"];

export const returningLessonSchema = z.enum(["again", "anotherWay", "asked", "missed"]);

const checkpointRefShape = { kind: z.enum(["boss", "finalBoss", "weekly"]), rematch: z.boolean() };

export const checkpointRefSchema = z
  .discriminatedUnion("mock", [
    z
      .object({
        ...checkpointRefShape,
        mock: z.literal(true),
        mockIdentity: mockIdentitySchema,
        written: z.literal(true).optional(),
      })
      .strict(),
    z.object({ ...checkpointRefShape, mock: z.literal(false) }).strict(),
  ])
  .meta({ id: "StudyCheckpointRef" });

export const blockScreenSchema = z.enum([
  "session",
  "lesson",
  "challenge",
  "essay",
  "mistakesPractice",
  "pattern",
  "unknown",
]);

export type BlockScreen = z.infer<typeof blockScreenSchema>;

/** Unknown readiness must go through the learner's action before navigating to a player. */
function getScreen(
  block: Pick<BlockScreenWork, "kind" | "lessonId" | "mistakesPractice" | "patternId">,
  { lessonReady }: { lessonReady: boolean | null },
): BlockScreen {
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
  block: Pick<BlockScreenWork, "kind" | "lessonId" | "mistakesPractice" | "patternId">,
  lessonStates?: ReadonlyMap<string, { status: string }>,
): BlockScreen {
  const state = block.lessonId ? lessonStates?.get(block.lessonId) : undefined;
  const lessonReady = block.lessonId && !state ? null : state?.status === "ready";

  return getScreen(block, { lessonReady });
}

export function isOutsidePlanLesson({
  reinforcement,
  returning,
}: Pick<BlockScreenWork, "reinforcement" | "returning">): boolean {
  return reinforcement || Boolean(returning);
}
