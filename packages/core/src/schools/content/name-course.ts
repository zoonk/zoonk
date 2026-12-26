import { findPlace } from "../places/find-place";
import { readName } from "../places/read-name";

const DEFAULT_PLACE = "default";

/** A grade and a subject as the curriculum's own country names them. */
export function nameCourse({
  gradeKey,
  language,
  placeCode,
  subjectKey,
}: {
  gradeKey: string;
  language: string;
  /** Null for a curriculum that belongs to no country. */
  placeCode: string | null;
  subjectKey: string;
}): { grade: string; subject: string } {
  const { languages, stages, subjects } = findPlace({ code: placeCode ?? DEFAULT_PLACE });
  const grade = stages.flatMap(({ grades }) => grades).find(({ key }) => key === gradeKey);
  const subject = subjects.find(({ key }) => key === subjectKey);

  return {
    grade: grade ? readName({ language, languages, name: grade.name }) : gradeKey,
    subject: subject ? readName({ language, languages, name: subject.name }) : subjectKey,
  };
}
