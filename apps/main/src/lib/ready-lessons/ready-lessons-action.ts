"use server";

import {
  type ReadyLessonsPage,
  readyLessonsQuerySchema,
} from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A search or the next page of the ready lessons; null when it can't be read. */
export async function readReadyLessonsAction(input: unknown): Promise<ReadyLessonsPage | null> {
  const parsed = readyLessonsQuerySchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("readReadyLessons", parsed.error);
    return null;
  }

  const result = await listReadyLessons(parsed.data);

  return result.status === "ready"
    ? { lessons: result.lessons, nextCursor: result.nextCursor }
    : null;
}
