import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonGuideline, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import {
  type ItemGuideline,
  loadItemGuideline,
  loadLinkedItemGuideline,
} from "@zoonk/core/library/items/item-guideline";
import { type ContentAnalytics, toContentAnalytics } from "../_shared/content-analytics";
import { lookUpSource } from "../research/look-up-source";
import { fromGuideline } from "../research/named-sources";

type GuidelineSkill = Parameters<typeof toContentAnalytics>[0]["scope"] & {
  description: string;
  exam?: { name: string | null } | null;
  id: string;
  language: string;
  name: string;
  ownerId: string | null;
  targetLanguage?: string | null;
};

type ItemGuidelineRequest = {
  analytics?: ContentAnalytics;
  /** The first is the set's most central skill. */
  skills: readonly GuidelineSkill[];
  /** A flagged question's rewrite reads the edition its notice is about. */
  sourceId?: string | null;
  wait: CallWait;
  workflowRunId: string;
};

function toQuery(skills: readonly GuidelineSkill[]): string {
  return skills.map((skill) => `${skill.name} ${skill.description}`).join(" ");
}

/** The health body's guideline the skills' questions rest on, the most central first; null for none. */
async function nameItemGuidelineStep({
  analytics,
  skills,
  workflowRunId,
}: ItemGuidelineRequest): Promise<LessonGuideline | null> {
  "use step";

  const [first] = skills;

  if (!first) {
    return null;
  }

  const { data } = await generateLessonLaws({
    analytics: toContentAnalytics({ analytics, scope: first, workflowRunId }),
    chapterTitle: first.name,
    courseTitle: first.exam?.name ?? first.name,
    isPrivate: skills.some((skill) => skill.ownerId !== null),
    language: first.language,
    lessonDescription: skills.map((skill) => skill.description).join(" "),
    lessonTitle: first.name,
    skills: skills.map((skill) => skill.name),
  });

  return data.guidelines[0] ?? null;
}

async function loadItemGuidelineStep(
  input: Parameters<typeof loadItemGuideline>[0],
): Promise<ItemGuideline | null> {
  "use step";
  return loadItemGuideline(input);
}

async function loadLinkedItemGuidelineStep(
  input: Parameters<typeof loadLinkedItemGuideline>[0],
): Promise<ItemGuideline | null> {
  "use step";
  return loadLinkedItemGuideline(input);
}

/** Names the guideline and looks up its current edition, searching for it when it's not known. */
async function findItemGuideline(request: ItemGuidelineRequest): Promise<ItemGuideline | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The guideline only grounds the writer: without it the questions are written without naming whose rule it is.
  const [named] = await Promise.allSettled([nameItemGuidelineStep(request)]);
  const guideline = named.status === "fulfilled" ? named.value : null;

  if (!guideline) {
    return null;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A guideline that can't be found leaves the questions to be written without it.
  const [found] = await Promise.allSettled([lookUpSource(fromGuideline(guideline).lookup)]);
  const sourceId = found.status === "fulfilled" ? found.value : null;

  if (!sourceId) {
    return null;
  }

  return loadItemGuidelineStep({
    query: toQuery(request.skills),
    searchTerms: guideline.passageTerms,
    sourceId,
  });
}

/**
 * The current edition of the guideline a set's or a skill's questions rest on. Questions a learner
 * waits on, or may soon, read the one the skills' lessons already link, with no model call; those
 * written ahead name it and look it up as lessons do. Null when the skills teach no health body's
 * recommendation or it can't be found: the questions are still written, without saying whose rule
 * it is.
 */
export async function readItemGuideline(
  request: ItemGuidelineRequest,
): Promise<ItemGuideline | null> {
  const { skills, sourceId, wait } = request;

  if (skills.length === 0 || skills.some((skill) => skill.targetLanguage)) {
    return null;
  }

  if (sourceId || wait !== "later") {
    return loadLinkedItemGuidelineStep({
      query: toQuery(skills),
      skillIds: skills.map((skill) => skill.id),
      sourceId,
    });
  }

  return findItemGuideline(request);
}
