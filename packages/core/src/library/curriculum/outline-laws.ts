import "server-only";
import { type LessonLaw, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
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

/** Room for a code of 1,500 articles' table of parts beside a few ordinary laws. */
const MAX_LAWS_CHARACTERS = 100_000;

export async function loadOutlineLaws(
  sourceIds: readonly string[],
): Promise<{ name: string; parts: string }[]> {
  if (sourceIds.length === 0) {
    return [];
  }

  const sources = await findCurrentSources(sourceIds);
  const unique = new Map([...sources.values()].map((source) => [source.id, source]));

  const laws = [...unique.values()].flatMap(({ extractedText, title }) =>
    extractedText ? [{ name: title, parts: describeLawContents(extractedText) }] : [],
  );

  return laws.filter(
    (_, index) =>
      laws.slice(0, index + 1).reduce((total, { parts }) => total + parts.length, 0) <=
      MAX_LAWS_CHARACTERS,
  );
}
