import "server-only";
import { type Filter, type TransactionClient, asc, db, getListedCourseWhere } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { toTerms } from "../../library/sources/material-pages";

const MAX_TERMS = 6;
const MATCHES_PER_TERM = 12;
const MAX_CHAPTERS = 8;

export type LibraryChapter = {
  course: { id: string; title: string };
  id: string;
  lessons: { id: string; isWritten: boolean; minutes: number; title: string }[];
  title: string;
};

const TAUGHT = { lesson: { setAsideAt: { isNull: true } } } satisfies Filter<"chapterLessons">;

/** Only a chapter whose lessons are named, so whoever gives it knows what's in it. */
const GIVEN = {
  homeCourse: {
    ...getListedCourseWhere({ targetLanguage: { isNull: true } }),
    organization: { slug: AI_ORG_SLUG },
  },
  lessons: TAUGHT,
  outlineStatus: "completed",
  visibility: "public",
} satisfies Filter<"chapters">;

function hasTerm(term: string): Filter<"chapters"> {
  const contains = { ilike: `%${escapeLike(term)}%` };

  return {
    OR: [
      { title: contains },
      { description: contains },
      { homeCourse: { title: contains } },
      { lessons: { lesson: { ...TAUGHT.lesson, title: contains } } },
    ],
  };
}

const CHAPTER_SELECT = {
  columns: { id: true, title: true },
  with: {
    homeCourse: { columns: { id: true, title: true } },
    lessons: {
      columns: {},
      orderBy: { position: "asc" },
      where: TAUGHT,
      with: {
        lesson: { columns: { contentStatus: true, estimatedMinutes: true, id: true, title: true } },
      },
    },
  },
} as const;

function findMatches(where: Filter<"chapters">) {
  return db.query.chapters.findMany({
    ...CHAPTER_SELECT,
    limit: MATCHES_PER_TERM,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { ...GIVEN, ...where },
  });
}

function toChapter({
  homeCourse,
  id,
  lessons,
  title,
}: Awaited<ReturnType<typeof findMatches>>[number]): LibraryChapter[] {
  return homeCourse
    ? [
        {
          course: homeCourse,
          id,
          lessons: lessons.map(({ lesson: { contentStatus, estimatedMinutes, ...lesson } }) => ({
            ...lesson,
            isWritten: contentStatus === "completed",
            minutes: estimatedMinutes,
          })),
          title,
        },
      ]
    : [];
}

export async function listGivableChapterIds(
  client: TransactionClient,
  courseId: string,
): Promise<string[]> {
  const placed = await client.query.courseChapters.findMany({
    columns: { chapterId: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { chapter: GIVEN, courseId },
  });

  return placed.map(({ chapterId }) => chapterId);
}

/** Of what can be given of each. */
export async function measureLibraryCourses(
  courseIds: readonly string[],
): Promise<Map<string, { chapters: number; lessons: number }>> {
  const placed = await db.query.courseChapters.findMany({
    columns: { courseId: true },
    where: { chapter: GIVEN, courseId: { in: [...courseIds] } },
    with: {
      chapter: { columns: {}, with: { lessons: { columns: { lessonId: true }, where: TAUGHT } } },
    },
  });

  const byCourse = Map.groupBy(placed, ({ courseId }) => courseId);

  return new Map(
    [...byCourse].map(([courseId, chapters]) => [
      courseId,
      {
        chapters: chapters.length,
        lessons: chapters.reduce((sum, { chapter }) => sum + chapter.lessons.length, 0),
      },
    ]),
  );
}

const FROM_A_COURSE = 2;

export async function loadLibraryChapters({
  chapterIds,
  courseIds,
  language,
}: {
  chapterIds: readonly string[];
  courseIds: readonly string[];
  language?: string;
}): Promise<LibraryChapter[]> {
  const given = { ...GIVEN, ...(language && { language }) } satisfies Filter<"chapters">;

  const starts = await db.query.courseChapters.findMany({
    columns: { chapterId: true, courseId: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { chapter: given, courseId: { in: [...courseIds] } },
  });

  const byCourse = Map.groupBy(starts, ({ courseId }) => courseId);

  const ids = [
    ...chapterIds,
    ...courseIds.flatMap((id) =>
      (byCourse.get(id) ?? []).slice(0, FROM_A_COURSE).map(({ chapterId }) => chapterId),
    ),
  ];

  const found = await db.query.chapters.findMany({
    ...CHAPTER_SELECT,
    where: { ...given, id: { in: ids } },
  });

  const byId = new Map(found.map((chapter) => [chapter.id, chapter]));

  return [...new Set(ids)].flatMap((id) => {
    const chapter = byId.get(id);
    return chapter ? toChapter(chapter) : [];
  });
}

/** For somebody who looks for a course: one that only shares “work” with what they typed isn't about it. */
export async function findChaptersAbout({
  language,
  words,
}: {
  language: string;
  words: string;
}): Promise<LibraryChapter[]> {
  const terms = [...toTerms(words)].slice(0, MAX_TERMS);

  const found =
    terms.length > 0
      ? await findMatches({ AND: terms.map((term) => hasTerm(term)), language })
      : [];

  return found.flatMap((chapter) => toChapter(chapter));
}

/** The nearest there are, for whoever reads them all and picks what fits. */
export async function findLibraryChapters({
  language,
  words,
}: {
  language: string;
  words: string;
}): Promise<LibraryChapter[]> {
  const terms = [...toTerms(words)].slice(0, MAX_TERMS);

  const matches = await Promise.all(
    terms.map((term) => findMatches({ ...hasTerm(term), language })),
  );

  const found = matches.flat();
  const hits = Map.groupBy(found, ({ id }) => id);

  return [...hits.values()]
    .toSorted((one, other) => other.length - one.length)
    .slice(0, MAX_CHAPTERS)
    .flatMap(([chapter]) => (chapter ? toChapter(chapter) : []));
}
