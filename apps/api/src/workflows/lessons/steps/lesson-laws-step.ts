import {
  type FoundLessonSource,
  type LessonLawsPrompt,
  linkLessonSources,
  replanUnsourcedLesson,
} from "@zoonk/core/library/lessons/lesson-laws";
import { nameLessonLaws } from "@zoonk/core/library/lessons/name-lesson-laws";

export async function nameLessonLawsStep(input: Parameters<typeof nameLessonLaws>[0]) {
  "use step";
  return nameLessonLaws(input);
}

export async function replanUnsourcedLessonStep(lessonId: string): Promise<void> {
  "use step";

  await replanUnsourcedLesson(lessonId);
}

export async function linkLessonSourcesStep({
  found,
  lessonId,
  prompt,
}: {
  found: FoundLessonSource[];
  lessonId: string;
  prompt: LessonLawsPrompt;
}): Promise<void> {
  "use step";

  await linkLessonSources({ lessonId, prompt, sources: found });
  await replanUnsourcedLesson(lessonId);
}
