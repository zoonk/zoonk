import { type StudySessionBlock } from "@zoonk/db";
import { lowercaseUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

type BlockScreenWork = Pick<StudySessionBlock, "kind" | "lessonId"> & {
  mistakesPractice?: boolean;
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
  "unknown",
]);

export type BlockScreen = z.infer<typeof blockScreenSchema>;

/** `unknown` for a lesson: its state must go through the learner's action before navigating to a player. */
export function getBlockScreen({
  kind,
  lessonId,
  mistakesPractice,
}: Pick<BlockScreenWork, "kind" | "lessonId" | "mistakesPractice">): BlockScreen {
  if (mistakesPractice) {
    return "mistakesPractice";
  }

  if (kind === "learn") {
    return lessonId ? "unknown" : "session";
  }

  if (kind === "checkpoint") {
    return "challenge";
  }

  return kind === "produce" ? "essay" : "session";
}

export function isOutsidePlanLesson({
  reinforcement,
  returning,
}: Pick<BlockScreenWork, "reinforcement" | "returning">): boolean {
  return reinforcement || Boolean(returning);
}
