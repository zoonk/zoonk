import "server-only";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonSources, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import {
  type ContentAnalytics,
  hasPrivateSkills,
  toContentAnalytics,
} from "../generation/content-analytics";
import { type PrivateScope } from "../private-to";
import { type LawReader } from "../sources/pick-source-articles";
import { type LessonLawsPrompt, loadLessonLawsInput, toLessonQuery } from "./lesson-laws";

/** The documents named, and what the article picker needs to read the laws among them. */
type NamedSources = LessonSources & {
  analytics: ReturnType<typeof toContentAnalytics>;
  prompt: LessonLawsPrompt;
  reader: LawReader;
};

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
}): Promise<NamedSources> {
  const context = toContentAnalytics({ analytics, scope, workflowRunId });
  const { data } = await generateLessonLaws({ ...prompt, analytics: context });

  const { chapterTitle, courseTitle, isPrivate, skills } = prompt;
  const chapter = [...new Set([courseTitle, chapterTitle])].join(": ");
  const reader = { chapter, description: toLessonQuery(prompt), isPrivate, skills };

  return { analytics: context, guidelines: data.guidelines, laws: data.laws, prompt, reader };
}

/** Null for a lesson that never reads laws or guidelines, or already has them. */
export async function nameLessonLaws({
  analytics,
  lessonId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
}): Promise<NamedSources | null> {
  const input = await loadLessonLawsInput(lessonId);

  if (!input) {
    return null;
  }

  return nameSources({ analytics, prompt: input.prompt, scope: input, workflowRunId });
}

export type SourcedSkill = PrivateScope & {
  description: string;
  exam?: { name: string | null } | null;
  id: string;
  language: string;
  name: string;
  targetLanguage?: string | null;
};

export type ItemSourcesRequest = {
  analytics?: ContentAnalytics;
  /** The first is the set's most central skill. */
  skills: readonly SourcedSkill[];
  /** A flagged question's rewrite reads the edition its notice is about. */
  sourceId?: string | null;
  wait: CallWait;
  workflowRunId: string;
};

export async function nameItemSources({
  analytics,
  skills,
  workflowRunId,
}: ItemSourcesRequest): Promise<NamedSources | null> {
  const [first] = skills;

  if (!first) {
    return null;
  }

  return nameSources({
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
}
