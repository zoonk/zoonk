import { type SuggestedCourse } from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { type SourcePage } from "./order-pages";
import { splitAtHeadings } from "./page-parts";

type OutlineLesson = {
  pageId: string;
  /** The names of its parts of the page. None when it has all of it. */
  parts: string[];
  title: string;
};

export type Outline = {
  chapters: { lessons: OutlineLesson[]; title: string }[];
  /** A thin icon's name. */
  icon: string;
  leftOut: { id: string; title: string; why: string }[];
  line: string;
  needs: string;
  /** The pages each picture goes with, by its number from 1. */
  pictures: { pageId: string; picture: number }[];
  title: string;
};

type Placed = OutlineLesson & { chapter: number; from: number; page: number };

const PART = /^(?:\d+\.)?(?<part>\d+)$/u;

function readPart(written: string, fallback: number): number {
  return Number(PART.exec(written.trim())?.groups?.part ?? fallback + 1) - 1;
}

/**
 * The lessons one page became, in its own order and with every heading in one of them: each goes on
 * to where the next starts, so nothing falls between two.
 */
function dividePage(page: SourcePage, lessons: readonly Placed[]): Placed[] {
  const parts = splitAtHeadings(page.text);

  const starts = lessons
    .toSorted((one, other) => one.from - other.from)
    .filter((lesson, index, all) => index === 0 || lesson.from > (all[index - 1]?.from ?? 0))
    .filter(({ from }) => from < parts.length);

  if (starts.length < 2) {
    return lessons.slice(0, 1).map((lesson) => ({ ...lesson, parts: [] }));
  }

  return starts.map((lesson, index) => {
    const from = index === 0 ? 0 : lesson.from;
    const until = starts[index + 1]?.from ?? parts.length;
    return { ...lesson, parts: parts.slice(from, until).map(({ name }) => name) };
  });
}

/** Chapters keep their order, so a lesson never goes back to one that ended. */
function toChapters(
  { chapters }: SuggestedCourse,
  lessons: readonly Placed[],
): Outline["chapters"] {
  const grouped: { chapter: number; lessons: OutlineLesson[]; title: string }[] = [];

  for (const { chapter, pageId, parts, title } of lessons) {
    const last = grouped.at(-1);
    const lesson = { pageId, parts, title };

    if (last && chapter <= last.chapter) {
      last.lessons.push(lesson);
    } else {
      grouped.push({ chapter, lessons: [lesson], title: chapters[chapter]?.title ?? "" });
    }
  }

  return grouped.map((group) => ({ lessons: group.lessons, title: group.title }));
}

/** A page from beside the course is a lesson where the model wants it: right before what needs it. */
function insertBeside({
  isBeside,
  placed,
  taught,
}: {
  isBeside: (page: number) => boolean;
  placed: readonly Placed[];
  taught: readonly Placed[];
}): Placed[] {
  return placed.reduce<Placed[]>(
    (course, lesson, index) => {
      if (!isBeside(lesson.page) || course.some(({ page }) => page === lesson.page)) {
        return course;
      }

      const next = placed.slice(index + 1).find(({ page }) => !isBeside(page));
      const at = course.findIndex(({ page }) => page === next?.page);
      return course.toSpliced(at === -1 ? course.length : at, 0, { ...lesson, parts: [] });
    },
    [...taught],
  );
}

/**
 * The course a model suggested, held to its pages: each is in it once, in the order the company has
 * them, or named as left out. One the model forgot is a lesson of its own, by the page's name.
 */
export function toOutline({
  beside = [],
  intro = null,
  pages: own,
  suggested,
}: {
  /** From another link, and a lesson only when the model needs it for one. */
  beside?: readonly SourcePage[];
  /** The page that introduces the course. Nobody misses it when it isn't a lesson. */
  intro?: string | null;
  /** In the company's own order. */
  pages: readonly SourcePage[];
  suggested: SuggestedCourse;
}): Outline {
  const pages = [...own, ...beside];

  const placed = suggested.chapters.flatMap(({ lessons }, chapter) =>
    lessons.map(({ from, page, title }): Placed => ({
      chapter,
      from: readPart(from, 0),
      page: page - 1,
      pageId: pages[page - 1]?.id ?? "",
      parts: [],
      title,
    })),
  );

  const leftOut = new Map(suggested.leftOut.map(({ page, why }) => [page - 1, why]));
  let chapter = 0;

  const taught = own.flatMap((page, index) => {
    const parts = placed.filter((lesson) => lesson.page === index);

    if (parts.length > 0) {
      const divided = dividePage(page, parts);
      chapter = Math.max(chapter, divided.at(-1)?.chapter ?? 0);
      return divided;
    }

    const forgotten: Placed = {
      chapter,
      from: 0,
      page: index,
      pageId: page.id,
      parts: [],
      title: page.title,
    };

    return leftOut.has(index) || page.id === intro ? [] : [forgotten];
  });

  const isBeside = (page: number) => page >= own.length && page < pages.length;
  const lessons = insertBeside({ isBeside, placed, taught });
  const kept = new Set(lessons.map((lesson) => lesson.page));
  const unsaid = [...pages.keys()].filter((page) => isBeside(page) && !leftOut.has(page));

  return {
    chapters: toChapters(suggested, lessons),
    icon: suggested.icon,
    leftOut: [...leftOut, ...unsaid.map((page) => [page, ""] as const)].flatMap(([index, why]) => {
      const page = pages[index];

      return !page || kept.has(index) || page.id === intro
        ? []
        : [{ id: page.id, title: page.title, why }];
    }),
    line: suggested.line,
    needs: suggested.needs,
    pictures: suggested.pictures.flatMap(({ page, picture }) => {
      const pageId = pages[page - 1]?.id;
      return pageId ? [{ pageId, picture }] : [];
    }),
    title: suggested.title,
  };
}
