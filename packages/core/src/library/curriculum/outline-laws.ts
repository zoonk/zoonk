import "server-only";
import { type LessonLaw, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { toContentAnalytics } from "../generation/content-analytics";
import { findCurrentSources } from "../lessons/lesson-laws";
import { describeLawContents } from "../sources/law-parts";
import { type BandInput } from "./band-outline";
import { type GoalSkillRef } from "./curriculum-scope";

export async function nameSkillLaws({
  analytics,
  plan,
  scope,
  skill,
  workflowRunId,
}: Omit<BandInput, "courseId"> & { skill: GoalSkillRef }): Promise<LessonLaw[]> {
  const { data } = await generateLessonLaws({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapterTitle: skill.name,
    courseTitle: plan.courseTitle,
    isPrivate: scope.ownerId !== null,
    language: scope.language,
    lessonDescription: skill.description,
    lessonTitle: skill.name,
    skills: [skill.name],
  });

  return data.laws;
}

export async function loadOutlineLaws(
  sourceIds: readonly string[],
): Promise<{ name: string; parts: string }[]> {
  if (sourceIds.length === 0) {
    return [];
  }

  const sources = await findCurrentSources(sourceIds);

  return uniqueBy([...sources.values()], (source) => source.id)
    .map(({ extractedText, title }) => ({
      name: title,
      parts: describeLawContents(extractedText ?? ""),
    }))
    .filter(({ parts }) => parts.length > 0);
}
