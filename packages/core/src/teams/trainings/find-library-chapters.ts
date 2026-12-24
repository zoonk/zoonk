import "server-only";
import { getListedCourseWhere, prisma } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { toTerms } from "../../library/sources/material-pages";

/** A few of what somebody typed names the subject. The rest only asks the same again. */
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
  lessons: { some: {} },
  outlineStatus: "completed" as const,
  visibility: "public" as const,
};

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
  homeCourse: { select: { id: true, title: true } },
  id: true,
  lessons: {
    orderBy: { position: "asc" },
    select: {
      lesson: { select: { contentStatus: true, estimatedMinutes: true, id: true, title: true } },
    },
  },
  title: true,
} as const;

function findMatches(where: ReturnType<typeof whereGiven>) {
  return prisma.chapter.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: CHAPTER_SELECT,
    take: MATCHES_PER_TERM,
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

/** Of a course somebody found whole, where it starts. */
const FROM_A_COURSE = 2;

/** The chapters a company can give among these, in this order, with where each of these courses starts after them. */
export async function loadLibraryChapters({
  chapterIds,
  courseIds,
  language,
}: {
  chapterIds: readonly string[];
  courseIds: readonly string[];
  language?: string;
}): Promise<LibraryChapter[]> {
  const starts = await prisma.courseChapter.findMany({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: { chapterId: true, courseId: true },
    where: { chapter: { ...GIVEN, language }, courseId: { in: [...courseIds] } },
  });

  const byCourse = Map.groupBy(starts, ({ courseId }) => courseId);

  const ids = [
    ...chapterIds,
    ...courseIds.flatMap((id) =>
      (byCourse.get(id) ?? []).slice(0, FROM_A_COURSE).map(({ chapterId }) => chapterId),
    ),
  ];

  const found = await prisma.chapter.findMany({
    select: CHAPTER_SELECT,
    where: { ...GIVEN, id: { in: ids }, language },
  });

  const byId = new Map(found.map((chapter) => [chapter.id, chapter]));

  return [...new Set(ids)].flatMap((id) => {
    const chapter = byId.get(id);
    return chapter ? toChapter(chapter) : [];
  });
}

/** What Zoonk's own library may have on something, those that share the most of its words first. */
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
