import "server-only";
import { prisma } from "@zoonk/db";
import { findCurrentSources } from "../lessons/lesson-laws";
import { type SourceVersion } from "../sources/content-review-flags";
import { pickLawPages, selectLawArticles, toLinkedSourcePages } from "../sources/law-pages";
import { formatMaterialPages } from "../sources/material-pages";

/** What a set's or a skill's questions read of a guideline, labels included: a few sections. */
const ITEM_GUIDELINE_CHARACTERS = 6000;

export type ItemGuideline = {
  /** Read in the query that read the text, so a newer edition flags what was written from this one. */
  source: SourceVersion;
  sources: string;
};

/**
 * Internal workflow bridge: the passages of a guideline's current edition that questions on these
 * skills are written from, picked by its passage terms and the skills' own words. Null when the
 * guideline has no readable text.
 */
export async function loadItemGuideline({
  query,
  searchTerms,
  sourceId,
}: {
  query: string;
  searchTerms: readonly string[];
  sourceId: string;
}): Promise<ItemGuideline | null> {
  const sources = await findCurrentSources([sourceId]);
  const current = sources.get(sourceId);

  if (!current?.extractedText) {
    return null;
  }

  const pages = toLinkedSourcePages({
    index: 0,
    isGuideline: true,
    source: { ...current, text: current.extractedText },
  });

  const [labels = []] = selectLawArticles({
    laws: [{ hints: [], isGuideline: true, pages, terms: searchTerms }],
    maxCharacters: ITEM_GUIDELINE_CHARACTERS,
    query,
  });

  const picked = pickLawPages({ labels, pages });

  if (picked.length === 0) {
    return null;
  }

  return {
    source: { contentHash: current.contentHash, sourceId: current.id },
    sources: formatMaterialPages(picked),
  };
}

/**
 * The guideline link of a lesson teaching these skills, the most central skill's first: the
 * current edition, with the terms that picked the lesson's passages. With `sourceId`, a link to
 * that edition, for its terms.
 */
async function findSkillGuidelineLink({
  skillIds,
  sourceId,
}: {
  skillIds: readonly string[];
  sourceId?: string | null;
}) {
  const links = await prisma.lessonSource.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      lesson: { select: { skills: { select: { skillId: true } } } },
      searchTerms: true,
      sourceId: true,
    },
    where: {
      lesson: { skills: { some: { skillId: { in: [...skillIds] } } } },
      source: sourceId
        ? { id: sourceId }
        : { replacedById: null, structure: { equals: "guideline", path: ["topic"] } },
    },
  });

  return skillIds
    .map((skillId) =>
      links.find((link) => link.lesson.skills.some((skill) => skill.skillId === skillId)),
    )
    .find((link) => link !== undefined);
}

/**
 * Internal workflow bridge: the guideline questions on these skills are written from without a
 * model call, read as `loadItemGuideline` reads it. With `sourceId`, that edition (or the one that
 * replaced it); otherwise the one a lesson teaching the skills links, null when none does.
 */
export async function loadLinkedItemGuideline({
  query,
  skillIds,
  sourceId,
}: {
  query: string;
  /** The most central first. */
  skillIds: readonly string[];
  sourceId?: string | null;
}): Promise<ItemGuideline | null> {
  const link = await findSkillGuidelineLink({ skillIds, sourceId });
  const linked = sourceId ?? link?.sourceId;

  if (!linked) {
    return null;
  }

  return loadItemGuideline({ query, searchTerms: link?.searchTerms ?? [], sourceId: linked });
}
