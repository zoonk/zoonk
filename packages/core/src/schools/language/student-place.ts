import { type LanguageLesson, type LanguagePath } from "../../library/courses/load-language-path";
import { type SchoolsDb } from "../access/in-schools";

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

export async function readLanguagePlace({
  db,
  path,
  personId,
}: {
  db: SchoolsDb;
  path: LanguagePath;
  personId: string;
}) {
  const { courseId, lessons } = path;

  const [place, works] = await Promise.all([
    db.query.studentCourses.findFirst({ where: { courseId, personId } }),
    db.query.works.findMany({
      columns: {},
      where: {
        assignment: { kind: "lesson", lessonId: { in: lessons.map(({ id }) => id) } },
        personId,
        state: { ne: "started" },
      },
      with: { assignment: { columns: { lessonId: true } } },
    }),
  ]);

  const done = new Set(works.flatMap(({ assignment }) => assignment.lessonId ?? []));
  return { ...findLanguagePlace({ chapterId: place?.chapterId ?? null, done, lessons }), place };
}
