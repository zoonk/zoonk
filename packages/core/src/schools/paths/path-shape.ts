import { type Filter } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** More than this is a course, and nobody finishes one beside their class's work. */
export const MOST_STOPS = 5;

/** `Assignment.path`. An activity of one student's path is ordinary work given to that student alone. */
const pathSchema = z.object({
  /** The answers that said they needed it, by id. */
  answerIds: z.array(uuidSchema()),
  /** What the whole path is for. */
  goalSkillId: uuidSchema(),
  /** The same in each of its activities. */
  id: uuidSchema(),
  /** From 0. One that's taken out leaves its place empty. */
  position: z.int().min(0),
});
export type PathPlace = z.output<typeof pathSchema>;

/** Null for work that isn't on a path. */
export function readPathPlace({ path }: { path: unknown }): PathPlace | null {
  return path === null ? null : pathSchema.parse(path);
}

/**
 * Whatever shows or counts what a class was given leaves out what's on one student's path, or seven students' paths
 * would be twenty rows of it.
 */
export const NOT_ON_A_PATH = { path: { isNull: true } } satisfies Filter<"assignments">;
export const ON_A_PATH = { path: { isNotNull: true } } satisfies Filter<"assignments">;

type OnPath = {
  kind: "lesson" | "practice";
  lessonId?: string | null;
  /** What a practice is on. */
  skillId?: string | null;
};

/** The same lesson, or a practice they still have to do, isn't put on a path again. One they did may be. */
export function isOnPath(
  stops: readonly (OnPath & { isDone: boolean })[],
  { kind, lessonId, skillId }: OnPath,
): boolean {
  return stops.some((stop) =>
    kind === "lesson"
      ? stop.kind === kind && stop.lessonId === lessonId
      : stop.kind === kind && stop.skillId === skillId && !stop.isDone,
  );
}
