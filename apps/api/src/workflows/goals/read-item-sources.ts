import {
  type ItemSources,
  loadItemSources,
  loadLinkedItemSources,
} from "@zoonk/core/library/items/item-sources";
import {
  type ItemSourcesRequest,
  type SourcedSkill,
  nameItemSources,
} from "@zoonk/core/library/lessons/name-lesson-laws";
import { lookUpNamedSources, toNamedSources } from "../research/named-sources";

const NOTHING_READ: ItemSources = { source: null, text: null, unreadLaws: [] };

function toQuery(skills: readonly SourcedSkill[]): string {
  return skills.map((skill) => `${skill.name} ${skill.description}`).join(" ");
}

async function nameItemSourcesStep(input: Parameters<typeof nameItemSources>[0]) {
  "use step";
  return nameItemSources(input);
}

async function loadItemSourcesStep(input: Parameters<typeof loadItemSources>[0]) {
  "use step";
  return loadItemSources(input);
}

async function loadLinkedItemSourcesStep(input: Parameters<typeof loadLinkedItemSources>[0]) {
  "use step";
  return loadLinkedItemSources(input);
}

async function findItemSources(request: ItemSourcesRequest): Promise<ItemSources> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The questions are written as those on no law or guideline are.
  const [named] = await Promise.allSettled([nameItemSourcesStep(request)]);
  const sources = named.status === "fulfilled" ? named.value : null;

  if (!sources) {
    return NOTHING_READ;
  }

  const { analytics, reader } = sources;

  const { found, unread } = await lookUpNamedSources({
    analytics,
    named: toNamedSources(sources),
    reader,
  });

  const read =
    found.length > 0 ? await loadItemSourcesStep({ found, query: toQuery(request.skills) }) : null;

  return {
    ...NOTHING_READ,
    ...read,
    unreadLaws: unread.flatMap(({ lookup }) => (lookup.kind === "law" ? [lookup.name] : [])),
  };
}

/**
 * What the questions are written from and checked against. A question a learner is blocked on reads
 * only what its skills' lessons already link, with no model call. The others name their laws and
 * guideline and look them up as lessons do, which takes about a minute the first time anyone needs
 * a document; those needed soon try the lessons' links first.
 */
export async function readItemSources(request: ItemSourcesRequest): Promise<ItemSources> {
  const { skills, sourceId, wait } = request;

  if (skills.length === 0 || skills.some((skill) => skill.targetLanguage)) {
    return NOTHING_READ;
  }

  const linked =
    sourceId || wait !== "later"
      ? await loadLinkedItemSourcesStep({
          query: toQuery(skills),
          skillIds: skills.map((skill) => skill.id),
          sourceId,
        })
      : null;

  if (linked || sourceId || wait === "learner") {
    return { ...NOTHING_READ, ...linked };
  }

  return findItemSources(request);
}
