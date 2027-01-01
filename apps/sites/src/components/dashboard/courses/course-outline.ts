import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";

type Chapters = BrandCourseDetail["chapters"];

export const toOutline = (chapters: Chapters) =>
  chapters.map(({ id, lessons }) => ({
    chapterId: id,
    lessonIds: lessons.map((lesson) => lesson.id),
  }));

export function inOrder<Row extends { id: string }>(
  rows: readonly Row[],
  ids: readonly string[],
): Row[] {
  return ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);
}

/** The lesson at `place` of a chapter, counted without it, wherever it stood before. */
export function putLesson(
  chapters: Chapters,
  { chapterId, id, place }: { chapterId: string; id: string; place: number },
): Chapters {
  const lesson = chapters.flatMap(({ lessons }) => lessons).find((row) => row.id === id);

  return lesson
    ? chapters.map((chapter) => {
        const lessons = chapter.lessons.filter((row) => row.id !== id);

        return {
          ...chapter,
          lessons: chapter.id === chapterId ? lessons.toSpliced(place, 0, lesson) : lessons,
        };
      })
    : chapters;
}

/** One place earlier or later in the whole course: past a chapter's edge it's in the next one. */
export function stepLesson(chapters: Chapters, id: string, by: -1 | 1): Chapters | null {
  const at = chapters.findIndex(({ lessons }) => lessons.some((row) => row.id === id));
  const chapter = chapters[at];

  if (!chapter) {
    return null;
  }

  const place = chapter.lessons.findIndex((row) => row.id === id) + by;

  if (place >= 0 && place < chapter.lessons.length) {
    return putLesson(chapters, { chapterId: chapter.id, id, place });
  }

  const next = chapters[at + by];

  return next
    ? putLesson(chapters, { chapterId: next.id, id, place: by === 1 ? 0 : next.lessons.length })
    : null;
}
