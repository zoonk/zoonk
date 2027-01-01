import { type LanguagePath } from "../../library/courses/load-language-path";
import { type SchoolsDb } from "../access/in-schools";
import { findLanguagePlace } from "./find-language-place";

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
