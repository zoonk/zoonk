import { type LanguagePath } from "../../library/courses/load-language-path";
import { type SchoolsDb } from "../access/in-schools";
import { listPersonIds } from "../people/person-ids";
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
  const ids = await listPersonIds(db, personId);

  const [places, done] = await Promise.all([
    db.query.studentCourses.findMany({ where: { courseId, personId: { in: ids } } }),
    readDoneLessons({ db, lessons, personId }),
  ]);

  // Where a record joined to theirs was counts until somebody says where this one is.
  const place = places.find((one) => one.personId === personId) ?? places[0];

  return { ...findLanguagePlace({ chapterId: place?.chapterId ?? null, done, lessons }), place };
}
