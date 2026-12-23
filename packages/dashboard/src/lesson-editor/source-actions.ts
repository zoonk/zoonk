"use server";

import { findLessonSources } from "@zoonk/core/brands/courses/find-lesson-sources";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function findLessonSourcesAction(
  lessonId: Unchecked<string>,
  words: Unchecked<string>,
) {
  return findLessonSources({ lessonId, words });
}
