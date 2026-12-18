"use server";

import { getAppLocale } from "@/i18n/locale";
import { logRefusedInput } from "@/lib/refused-input";
import {
  type ReadyLessonsPage,
  readyLessonsQuerySchema,
} from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";

/** A search or the next page of the ready lessons; null when it can't be read. */
export async function readReadyLessonsAction(input: unknown): Promise<ReadyLessonsPage | null> {
  const parsed = readyLessonsQuerySchema.omit({ language: true }).safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("readReadyLessons", parsed.error);
    return null;
  }

  const result = await listReadyLessons({ ...parsed.data, language: await getAppLocale() });

  return result.status === "ready"
    ? { lessons: result.lessons, nextCursor: result.nextCursor }
    : null;
}
