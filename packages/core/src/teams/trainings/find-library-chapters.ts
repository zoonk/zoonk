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
function whereGiven({ language, term }: { language: string; term: string }) {
  const contains = { contains: escapeLike(term), mode: "insensitive" as const };

  return {
    OR: [
      { title: contains },
      { description: contains },
      { homeCourse: { title: contains } },
      { lessons: { some: { lesson: { title: contains } } } },
    ],
    homeCourse: {
      ...getListedCourseWhere({ targetLanguage: null }),
      organization: { slug: AI_ORG_SLUG },
    },
    language,
    lessons: { some: {} },
    outlineStatus: "completed" as const,
    visibility: "public" as const,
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
