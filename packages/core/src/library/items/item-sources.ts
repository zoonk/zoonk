import "server-only";
import { db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import {
  type FoundLessonSource,
  findCurrentSources,
  isGuidelineSource,
  toLinkedPages,
} from "../lessons/lesson-laws";
import { type SourceVersion } from "../sources/content-review-flags";
import { selectLawArticles } from "../sources/law-pages";
import { readLinkedPages } from "../sources/linked-pages";
import { formatMaterialPages } from "../sources/material-pages";
import { toSourceTitle } from "../sources/source-contract";

/** Twice a lesson's: a mock asks a skill's whole part of the law, ten questions at a time. */
const ITEM_LAW_CHARACTERS = 24_000;

const ITEM_GUIDELINE_CHARACTERS = 6000;

/** What a question's writer and its key check read of the laws and guidelines its skill rests on. */
export type ItemSources = {
  /**
   * The most central document, read in the query that read the text, so a newer edition flags what
   * was written from this one. Null when none could be read.
   */
  source: SourceVersion | null;
  text: string | null;
  /** Laws the skill rests on whose text couldn't be read. */
  unreadLaws: string[];
};

/** Internal workflow bridge: reads the current editions; null when none has readable text. */
export async function loadItemSources({
  found,
  query,
}: {
  /** The most central first. */
  found: readonly FoundLessonSource[];
  query: string;
}): Promise<Pick<ItemSources, "source" | "text"> | null> {
  const current = await findCurrentSources(found.map((entry) => entry.sourceId));

  const texts = uniqueBy(
    found.flatMap(({ articles, searchTerms, sourceId }) => {
      const source = current.get(sourceId);
      return source ? [{ articles, searchTerms, source }] : [];
    }),
    ({ source }) => source.id,
  ).map(({ articles, searchTerms, source }, index) => ({
    isGuideline: isGuidelineSource(source),
    pages: toLinkedPages({ index, source: { ...source, title: toSourceTitle(source) } }),
    picked: articles,
    terms: searchTerms,
    version: { contentHash: source.contentHash, sourceId: source.id },
  }));

  const laws = texts.filter((text) => !text.isGuideline);
  const labels = selectLawArticles({ laws, maxCharacters: ITEM_LAW_CHARACTERS, query });

  const pages = [
    ...readLinkedPages({
      linked: laws.map((law, index) => ({ ...law, articles: labels[index] ?? [] })),
      query,
    }),
    ...readLinkedPages({
      linked: texts.filter((text) => text.isGuideline).map((text) => ({ ...text, articles: [] })),
      maxCharacters: ITEM_GUIDELINE_CHARACTERS,
      query,
    }),
  ];

  const read = texts.find(({ version }) =>
    pages.some((page) => page.sourceId === version.sourceId),
  );

  return read ? { source: read.version, text: formatMaterialPages(pages) } : null;
}

/** The most central skill's lesson that links any; with `sourceId`, a link to that edition. */
async function findSkillLinks({
  skillIds,
  sourceId,
}: {
  skillIds: readonly string[];
  sourceId?: string | null;
}): Promise<FoundLessonSource[]> {
  const links = await db.query.lessonSources.findMany({
    columns: { articles: true, lessonId: true, searchTerms: true, sourceId: true },
    orderBy: { createdAt: "asc" },
    where: {
      lesson: { skills: { skillId: { in: [...skillIds] } } },
      source: sourceId ? { id: sourceId } : { replacedById: { isNull: true } },
    },
    with: { lesson: { columns: {}, with: { skills: { columns: { skillId: true } } } } },
  });

  const central = skillIds
    .map((skillId) =>
      links.find((link) => link.lesson.skills.some((skill) => skill.skillId === skillId)),
    )
    .find((link) => link !== undefined);

  return links.filter((link) => link.lessonId === central?.lessonId);
}

/**
 * Internal workflow bridge, with no model call. With `sourceId`, that edition (or the one that
 * replaced it); otherwise what a lesson teaching the skills links.
 */
export async function loadLinkedItemSources({
  query,
  skillIds,
  sourceId,
}: {
  query: string;
  /** The most central first. */
  skillIds: readonly string[];
  sourceId?: string | null;
}): Promise<Pick<ItemSources, "source" | "text"> | null> {
  const links = await findSkillLinks({ skillIds, sourceId });
  const unlinked = sourceId ? [{ articles: [], searchTerms: [], sourceId }] : [];

  return loadItemSources({ found: links.length > 0 ? links : unlinked, query });
}
