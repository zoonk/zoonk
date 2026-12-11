import { type LessonSources, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import {
  type FoundLessonSource,
  type LessonLawsPrompt,
  linkLessonSources,
  loadLessonLawsInput,
  replanUnsourcedLesson,
} from "@zoonk/core/library/lessons/lesson-laws";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";

export type NamedLessonLaws = LessonSources & { prompt: LessonLawsPrompt };

/** Null for a lesson that never reads laws or guidelines, or already has them. */
export async function nameLessonLawsStep({
  analytics,
  lessonId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
}): Promise<NamedLessonLaws | null> {
  "use step";

  const input = await loadLessonLawsInput(lessonId);

  if (!input) {
    return null;
  }

  const { data } = await generateLessonLaws({
    ...input.prompt,
    analytics: toContentAnalytics({ analytics, scope: input, workflowRunId }),
  });

  return { guidelines: data.guidelines, laws: data.laws, prompt: input.prompt };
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
