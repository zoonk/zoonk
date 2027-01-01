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

  const ahead = start < 0 ? [] : lessons.slice(start);
  const waiting = ahead.find(({ id, isHeld }) => !isHeld && !done.has(id)) ?? null;

  const next = waiting?.ready ? waiting : null;
  const review = lessons.filter((lesson) => lesson.ready && done.has(lesson.id));
  const open = next ? [...review, next] : review;
  return { next, open, review, waiting };
}
