/**
 * The lessons of a course a student may open, and which is next for them. Those up to the one after the
 * class's last, or all of them when the teacher lets them go ahead. In a class nobody has given or taught a
 * lesson, everyone takes a course somebody added one lesson at a time. The course a class has by itself waits for
 * its teacher, or a student would find lessons of every subject there that nobody gave them.
 */
export function findOpenLessons<Lesson extends { id: string }>({
  classLessonIds,
  doneLessonIds,
  lessons,
  mayGoAhead,
  waitsForClass,
}: {
  classLessonIds: readonly string[];
  doneLessonIds: readonly string[];
  lessons: readonly Lesson[];
  mayGoAhead: boolean;
  /** Nobody added it: it's the one of what the class is taught. */
  waitsForClass: boolean;
}): { next: Lesson | null; open: Lesson[] } {
  const reached = new Set(classLessonIds);
  const done = new Set(doneLessonIds);
  const last = lessons.findLastIndex(({ id }) => reached.has(id));
  const first = lessons.findIndex(({ id }) => !done.has(id));
  const own = first === -1 ? lessons.length : first + (waitsForClass ? 0 : 1);
  const upTo = last === -1 ? own : last + 2;
  const open = mayGoAhead ? [...lessons] : lessons.slice(0, upTo);
  return { next: open.find(({ id }) => !done.has(id)) ?? null, open };
}
