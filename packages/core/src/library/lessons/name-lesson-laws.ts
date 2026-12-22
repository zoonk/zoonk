import "server-only";
import { type CallWait } from "@zoonk/ai/provider-options";
import {
  type LessonGuideline,
  type LessonSources,
  generateLessonLaws,
} from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import {
  type ContentAnalytics,
  hasPrivateSkills,
  toContentAnalytics,
} from "../generation/content-analytics";
import { type PrivateScope } from "../private-to";
import { type LessonLawsPrompt, loadLessonLawsInput } from "./lesson-laws";

async function nameSources({
  analytics,
  scope,
  prompt,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  scope: PrivateScope;
  prompt: LessonLawsPrompt;
  workflowRunId: string;
}) {
  const { data } = await generateLessonLaws({
    ...prompt,
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
  });

  return { guidelines: data.guidelines, laws: data.laws, prompt };
}

export type NamedLessonLaws = LessonSources & { prompt: LessonLawsPrompt };

/** Null for a lesson that never reads laws or guidelines, or already has them. */
export async function nameLessonLaws({
  analytics,
  lessonId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
}): Promise<NamedLessonLaws | null> {
  const input = await loadLessonLawsInput(lessonId);

  if (!input) {
    return null;
  }

  return nameSources({ analytics, prompt: input.prompt, scope: input, workflowRunId });
}

export type GuidelineSkill = Parameters<typeof toContentAnalytics>[0]["scope"] & {
  description: string;
  exam?: { name: string | null } | null;
  id: string;
  language: string;
  name: string;
  ownerId: string | null;
  targetLanguage?: string | null;
};

export type ItemGuidelineRequest = {
  analytics?: ContentAnalytics;
  /** The first is the set's most central skill. */
  skills: readonly GuidelineSkill[];
  /** A flagged question's rewrite reads the edition its notice is about. */
  sourceId?: string | null;
  wait: CallWait;
  workflowRunId: string;
};

export async function nameItemGuideline({
  analytics,
  skills,
  workflowRunId,
}: ItemGuidelineRequest): Promise<LessonGuideline | null> {
  const [first] = skills;

  if (!first) {
    return null;
  }

  const data = await nameSources({
    analytics,
    prompt: {
      chapterTitle: first.name,
      courseTitle: first.exam?.name ?? first.name,
      isPrivate: hasPrivateSkills(skills),
      language: first.language,
      lessonDescription: skills.map((skill) => skill.description).join(" "),
      lessonTitle: first.name,
      skills: skills.map((skill) => skill.name),
    },
    scope: first,
    workflowRunId,
  });

  return data.guidelines[0] ?? null;
}
