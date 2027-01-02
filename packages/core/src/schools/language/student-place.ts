import { type LanguagePath } from "../../library/courses/load-language-path";
import { type SchoolsDb } from "../access/in-schools";
import { readDoneLessons } from "../work/done-lessons";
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

  const [place, done] = await Promise.all([
    db.query.studentCourses.findFirst({ where: { courseId, personId } }),
    readDoneLessons({ db, lessons, personId }),
  ]);

  return { ...findLanguagePlace({ chapterId: place?.chapterId ?? null, done, lessons }), place };
}
