import { type LanguageLesson } from "../../library/courses/load-language-path";

export function findLanguagePlace({
  chapterId,
  done,
  lessons,
}: {
  chapterId: string | null;
  done: ReadonlySet<string>;
  lessons: readonly LanguageLesson[];
}) {
  const start =
    chapterId === null ? 0 : lessons.findIndex((lesson) => lesson.chapterId === chapterId);

  const waiting =
    start < 0
      ? null
      : (lessons.find((lesson, index) => index >= start && !done.has(lesson.id)) ?? null);

  const next = waiting?.ready ? waiting : null;
  const review = lessons.filter((lesson) => lesson.ready && done.has(lesson.id));
  const open = next ? [...review, next] : review;
  return { next, open, review, waiting };
}
