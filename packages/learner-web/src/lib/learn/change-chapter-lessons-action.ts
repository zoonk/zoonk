"use server";

import { changeChapterLessons } from "@zoonk/core/plans/change-chapter-lessons";
import { changeChapterLessonsSchema } from "@zoonk/core/plans/chapter-lessons-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { logRefusedInput } from "../refused-input";

const inputSchema = changeChapterLessonsSchema.extend({ goalId: uuidSchema() });

export async function changeChapterLessonsAction(
  input: Unchecked<{ chapterId: string; goalId: string; quote: string }>,
): Promise<boolean> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("changeChapterLessonsAction", parsed.error);
    return false;
  }

  const result = await changeChapterLessons(parsed.data);
  return result.status === "applied";
}
