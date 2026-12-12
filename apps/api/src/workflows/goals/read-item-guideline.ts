import { hasPrivateSkills } from "@zoonk/core/library/generation/content-analytics";
import {
  type ItemGuideline,
  loadItemGuideline,
  loadLinkedItemGuideline,
} from "@zoonk/core/library/items/item-guideline";
import {
  type GuidelineSkill,
  type ItemGuidelineRequest,
  nameItemGuideline,
} from "@zoonk/core/library/lessons/name-lesson-laws";
import { lookUpSource } from "../research/look-up-source";
import { fromGuideline } from "../research/named-sources";

function toQuery(skills: readonly GuidelineSkill[]): string {
  return skills.map((skill) => `${skill.name} ${skill.description}`).join(" ");
}

async function nameItemGuidelineStep(input: Parameters<typeof nameItemGuideline>[0]) {
  "use step";
  return nameItemGuideline(input);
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

async function findItemGuideline(request: ItemGuidelineRequest): Promise<ItemGuideline | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The guideline only grounds the writer: without it the questions are written without naming whose rule it is.
  const [named] = await Promise.allSettled([nameItemGuidelineStep(request)]);
  const guideline = named.status === "fulfilled" ? named.value : null;

  if (!guideline) {
    return null;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A guideline that can't be found leaves the questions to be written without it.
  const [found] = await Promise.allSettled([
    lookUpSource({
      isPrivate: hasPrivateSkills(request.skills),
      source: fromGuideline(guideline).lookup,
    }),
  ]);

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
 * Questions a learner waits on, or may soon, read the guideline the skills' lessons already link, with
 * no model call; those written ahead name it and look it up as lessons do. Null when there's none:
 * the questions are still written, without saying whose rule it is.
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
