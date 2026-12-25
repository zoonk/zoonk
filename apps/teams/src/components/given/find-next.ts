import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { type z } from "zod";

type Lesson = z.output<typeof seeCourse.output>["lessons"][number];

/** What they go on with: one their practice showed they know is only there to open. */
export function findNext(lessons: readonly Lesson[]) {
  return lessons.find(({ isDone, isKnown }) => !isDone && !isKnown);
}

export function isBegun(lessons: readonly Lesson[]): boolean {
  return lessons.some(({ isDone, isStarted }) => isDone || isStarted);
}
