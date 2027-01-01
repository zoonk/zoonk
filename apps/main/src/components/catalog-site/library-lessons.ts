import "server-only";
import {
  type LibraryChapterRoute,
  type LibraryLessonRoute,
  type LibraryOutline,
} from "@/data/catalog/resolve-catalog-route";
import { getLessonHref } from "@/lib/public/public-hrefs";
import { listExamPageLessons } from "@zoonk/core/exams/page/get-exam-page";
import { findLessonPlay } from "@zoonk/core/library/instruments/lesson-play";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import {
  type PublicLibraryLesson,
  getPublicLibraryLessons,
} from "@zoonk/core/library/lessons/get-public-library-lesson";

type OutlineLesson = Pick<
  LibraryOutline["levels"][number]["chapters"][number]["lessons"][number],
  "estimatedMinutes" | "id" | "slug" | "title"
>;

/** A lesson's own first words, which are all a page draws of it: its opening screen, or its line. */
export type LessonPicture = {
  description: string | null;
  play: PlayScore | null;
  screen: Extract<PublicLibraryLesson["firstScreen"], { kind: "choice" | "text" }> | null;
};

export type ShownLesson = {
  href: ReturnType<typeof getLessonHref>;
  id: string;
  minutes: number;
  number: number;
  picture: LessonPicture;
  title: string;
};

/** Up to this many of a list's lessons show how they open; the rest show their number. */
const PICTURED = 6;

function toPicture(lesson: PublicLibraryLesson | null): LessonPicture {
  const screen = lesson?.firstScreen;

  return {
    description: lesson?.description ?? null,
    play: lesson && findLessonPlay(lesson.identityKey),
    screen: screen?.kind === "choice" || screen?.kind === "text" ? screen : null,
  };
}

type Placement = { chapter: { slug: string }; lesson: OutlineLesson; number: number };

/** A chapter's lessons, numbered in it. */
export function placeLessons(chapter: {
  lessons: readonly OutlineLesson[];
  slug: string;
}): Placement[] {
  return chapter.lessons.map((lesson, index) => ({ chapter, lesson, number: index + 1 }));
}

/** The chapter's other lessons: the ones after this, or at its end the ones before. */
export function placeOtherLessons({
  chapter,
  lesson,
}: Pick<LibraryLessonRoute, "chapter" | "lesson">) {
  const placed = placeLessons(chapter);
  const at = placed.findIndex((place) => place.lesson.id === lesson.id);
  const after = placed.slice(at + 1);
  const isAfter = after.length > 0;

  return { isAfter, placements: isAfter ? after : placed.slice(0, at) };
}

const SHOWN_CHAPTERS = 4;

/** This chapter and the ones after it, numbered in their course; at its end, the last ones. */
export function placeChapters({
  chapters,
  number,
  total,
}: Pick<LibraryChapterRoute, "chapters" | "number" | "total">) {
  const start = Math.max(0, Math.min(number - 1, total - SHOWN_CHAPTERS));

  return chapters
    .slice(start, start + SHOWN_CHAPTERS)
    .map((chapter, index) => ({ ...chapter, number: start + index + 1 }));
}

async function withPictures(
  lessons: readonly Omit<ShownLesson, "picture">[],
): Promise<ShownLesson[]> {
  const pictured = await getPublicLibraryLessons(
    lessons.slice(0, PICTURED).map((lesson) => lesson.id),
  );

  return lessons.map((lesson) => ({
    ...lesson,
    picture: toPicture(pictured.get(lesson.id) ?? null),
  }));
}

export async function readShownLessons({
  params,
  placements,
}: {
  params: { brandSlug: string; courseSlug: string };
  placements: readonly Placement[];
}): Promise<ShownLesson[]> {
  return withPictures(
    placements.map(({ chapter, lesson, number }) => ({
      href: getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: lesson.slug }),
      id: lesson.id,
      minutes: lesson.estimatedMinutes,
      number,
      title: lesson.title,
    })),
  );
}

/** A lesson from each of the exam's subjects, opened in the course it belongs to. */
export async function readExamLessons(
  course: Parameters<typeof listExamPageLessons>[0],
): Promise<ShownLesson[]> {
  const lessons = await listExamPageLessons(course);

  return withPictures(
    lessons.map(({ slug, ...lesson }, index) => ({
      href: getLessonHref({ ...lesson, lessonSlug: slug }),
      id: lesson.id,
      minutes: lesson.minutes,
      number: index + 1,
      title: lesson.title,
    })),
  );
}

/**
 * The lesson a first screen shows: the first that opens with a question, else with words, else one
 * that is played, else one that has a line. The rail under it gets that lesson back without what the
 * first screen drew.
 */
export function pickSample(lessons: readonly ShownLesson[]): {
  rail: ShownLesson[];
  sample: ShownLesson | null;
} {
  const sample =
    lessons.find((lesson) => lesson.picture.screen?.kind === "choice") ??
    lessons.find((lesson) => lesson.picture.screen) ??
    lessons.find((lesson) => lesson.picture.play) ??
    lessons.find((lesson) => lesson.picture.description) ??
    null;

  return {
    rail: lessons.map((lesson) =>
      lesson.id === sample?.id
        ? {
            ...lesson,
            picture: {
              description:
                (lesson.picture.screen ?? lesson.picture.play) ? lesson.picture.description : null,
              play: null,
              screen: null,
            },
          }
        : lesson,
    ),
    sample,
  };
}
