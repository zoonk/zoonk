import "server-only";
import { type Filter, and, getListedCourseWhere, likePattern, or, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

function findMatches({
  language,
  limit,
  where,
}: {
  language: string;
  limit: number;
  where: Filter<"Chapter">;
}) {
  return prisma.orm.public.Chapter.where((chapter) =>
    and(
      chapter.homeCourse.some(getListedCourseWhere()),
      chapter.language.eq(language),
      chapter.visibility.eq("public"),
    ),
  )
    .where(where)
    .orderBy([(chapter) => chapter.createdAt.desc(), (chapter) => chapter.id.desc()])
    .limit(limit)
    .include("homeCourse", (course) =>
      course
        .select("id", "slug", "title")
        .include("organization", (organization) => organization.select("slug")),
    )
    .all();
}

type ChapterMatch = Awaited<ReturnType<typeof findMatches>>[number];

function getDescriptionWhere({
  normalizedSearch,
  query,
}: {
  normalizedSearch: string;
  query: string;
}): Filter<"Chapter"> {
  const terms = [...new Set([query.trim(), normalizedSearch].filter(Boolean))];

  return (chapter) =>
    or(...terms.map((term) => chapter.description.ilike(likePattern.contains(term))));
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

  const ranks = await Promise.all([
    findMatches({
      language,
      limit,
      where: (chapter) => chapter.normalizedTitle.eq(normalizedSearch),
    }),
    findMatches({
      language,
      limit,
      where: (chapter) => chapter.normalizedTitle.ilike(likePattern.contains(normalizedSearch)),
    }),
    findMatches({ language, limit, where: getDescriptionWhere({ normalizedSearch, query }) }),
  ]);

  return keepFirstPerId(ranks.flat()).slice(0, limit);
}
