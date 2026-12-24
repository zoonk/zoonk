import "server-only";
import { type Filter, db, desc, getListedCourseWhere } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

const searchResultInclude = {
  with: {
    homeCourse: {
      columns: { id: true, slug: true, title: true },
      with: { organization: { columns: { slug: true } } },
    },
  },
} as const;

function findMatches({ limit, where }: { limit: number; where: Filter<"chapters"> }) {
  return db.query.chapters.findMany({
    ...searchResultInclude,
    limit,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where,
  });
}

type ChapterMatch = Awaited<ReturnType<typeof findMatches>>[number];

function getDescriptionWhere({
  normalizedSearch,
  query,
}: {
  normalizedSearch: string;
  query: string;
}) {
  const terms = [...new Set([query.trim(), normalizedSearch].filter(Boolean))];

  return { OR: terms.map((term) => ({ description: { ilike: `%${escapeLike(term)}%` } })) };
}

function keepFirstPerId(chapters: ChapterMatch[]) {
  return chapters.filter(
    (chapter, index) => chapters.findIndex((item) => item.id === chapter.id) === index,
  );
}

export async function searchLibraryChapters({
  language,
  limit,
  query,
}: {
  language: string;
  limit: number;
  query: string;
}): Promise<ChapterMatch[]> {
  const normalizedSearch = normalizeString(query);

  if (!normalizedSearch) {
    return [];
  }

  const baseWhere: Filter<"chapters"> = {
    homeCourse: getListedCourseWhere(),
    language,
    visibility: "public",
  };

  const ranks = await Promise.all([
    findMatches({ limit, where: { ...baseWhere, normalizedTitle: normalizedSearch } }),
    findMatches({
      limit,
      where: { ...baseWhere, normalizedTitle: { ilike: `%${escapeLike(normalizedSearch)}%` } },
    }),
    findMatches({
      limit,
      where: { ...baseWhere, ...getDescriptionWhere({ normalizedSearch, query }) },
    }),
  ]);

  return keepFirstPerId(ranks.flat()).slice(0, limit);
}
