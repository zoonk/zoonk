import "server-only";
import { asc, db, type Filter, getListedCourseWhere } from "@zoonk/db";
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

/** Only a chapter whose lessons are named, so whoever gives it knows what's in it. */
const GIVEN = {
  homeCourse: {
    ...getListedCourseWhere({ targetLanguage: null }),
    organization: { slug: AI_ORG_SLUG },
  },
  lessons: true,
  outlineStatus: "completed",
  visibility: "public",
} satisfies Filter<"chapters">;

function whereGiven({ language, term }: { language: string; term: string }) {
  const contains = { contains: escapeLike(term), mode: "insensitive" as const };

  return {
    ...GIVEN,
    OR: [
      { title: contains },
      { description: contains },
      { homeCourse: { title: contains } },
      { lessons: { some: { lesson: { title: contains } } } },
    ],
    language,
  };
}

const CHAPTER_SELECT = {
  columns: { id: true, title: true },
  with: {
    homeCourse: { columns: { id: true, title: true } },
    lessons: {
      columns: {},
      with: {
        lesson: { columns: { contentStatus: true, estimatedMinutes: true, id: true, title: true } },
      },
      orderBy: { position: "asc" },
    },
  },
} as const;

function findMatches(where: ReturnType<typeof whereGiven>) {
  return db.query.chapters.findMany({
    ...CHAPTER_SELECT,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    limit: MATCHES_PER_TERM,
    where,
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
  const starts = await db.query.courseChapters.findMany({
    columns: { chapterId: true, courseId: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { chapter: { ...GIVEN, language }, courseId: { in: [...courseIds] } },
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
    where: { ...GIVEN, id: { in: [...ids] }, language },
  });

  const byId = new Map(found.map((chapter) => [chapter.id, chapter]));

  return [...new Set(ids)].flatMap((id) => {
    const chapter = byId.get(id);
    return chapter ? toChapter(chapter) : [];
  });
}

export async function findLibraryChapters({
  language,
  words,
}: {
  language: string;
  words: string;
}): Promise<LibraryChapter[]> {
  const terms = [...toTerms(words)].slice(0, MAX_TERMS);

  const matches = await Promise.all(
    terms.map((term) => findMatches(whereGiven({ language, term }))),
  );

  const found = matches.flat();
  const hits = Map.groupBy(found, ({ id }) => id);

  return [...hits.values()]
    .toSorted((one, other) => other.length - one.length)
    .slice(0, MAX_CHAPTERS)
    .flatMap(([chapter]) => (chapter ? toChapter(chapter) : []));
}
