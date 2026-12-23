"use server";

import { openMistakeLesson } from "@zoonk/core/mistakes/open-mistake-lesson";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function resolveMistakeLessonAction(
  mistakeId: Unchecked<string>,
): Promise<string | null> {
  if (!isUuid(mistakeId)) {
    return null;
  }

  const result = await openMistakeLesson(mistakeId);
  return result.status === "ready" ? result.lesson.id : null;
}
