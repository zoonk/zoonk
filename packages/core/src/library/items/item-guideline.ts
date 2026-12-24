import "server-only";
import { and, jsonAt, listOf, prisma, related } from "@zoonk/db";
import { findCurrentSources } from "../lessons/lesson-laws";
import { type SourceVersion } from "../sources/content-review-flags";
import { toLinkedSourcePages } from "../sources/law-pages";
import { readLinkedPages } from "../sources/linked-pages";
import { formatMaterialPages } from "../sources/material-pages";
import { toSourceTitle } from "../sources/source-contract";

const ITEM_GUIDELINE_CHARACTERS = 6000;

export type ItemGuideline = {
  /** Read in the query that read the text, so a newer edition flags what was written from this one. */
  source: SourceVersion;
  sources: string;
};

/** Internal workflow bridge: reads the current edition; null when it has no readable text. */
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
    source: { ...current, text: current.extractedText, title: toSourceTitle(current) },
  });

  const picked = readLinkedPages({
    linked: [{ articles: [], isGuideline: true, pages, terms: searchTerms }],
    maxCharacters: ITEM_GUIDELINE_CHARACTERS,
    query,
  });

  if (picked.length === 0) {
    return null;
  }

  return {
    source: { contentHash: current.contentHash, sourceId: current.id },
    sources: formatMaterialPages(picked),
  };
}

/** The most central skill's link first; with `sourceId`, a link to that edition, for its terms. */
async function findSkillGuidelineLink({
  skillIds,
  sourceId,
}: {
  skillIds: readonly string[];
  sourceId?: string | null;
}) {
  const links = await prisma.orm.public.LessonSource.where((link) =>
    and(
      link.lesson.some((lesson) => lesson.skills.some((tag) => tag.skillId.in([...skillIds]))),
      link.source.some((source, tools) =>
        sourceId
          ? source.id.eq(sourceId)
          : and(
              source.replacedById.isNull(),
              jsonAt(tools, source.structure, ["topic"]).eq("guideline"),
            ),
      ),
    ),
  )
    .orderBy((link) => link.createdAt.asc())
    .select("searchTerms", "sourceId")
    .include("lesson", (lesson) =>
      lesson.select("id").include("skills", (tags) => tags.select("skillId")),
    )
    .all();

  return skillIds
    .map((skillId) =>
      links.find((link) => related(link.lesson).skills.some((tag) => tag.skillId === skillId)),
    )
    .find((link) => link !== undefined);
}

/**
 * Internal workflow bridge, with no model call. With `sourceId`, that edition (or the one that
 * replaced it); otherwise the one a lesson teaching the skills links.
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

  return loadItemGuideline({
    query,
    searchTerms: listOf(link?.searchTerms ?? null),
    sourceId: linked,
  });
}
