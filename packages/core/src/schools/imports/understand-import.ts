import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { listGradeNames } from "../places/read-grades";
import { findSchoolPlace } from "../schools/school-place";
import { readExistingPeople } from "./existing-people";
import { type ImportContent } from "./import-content";
import { understandList } from "./understand-list";

/** The list read again with every answer so far, beside whoever the school has by now. */
export async function understandImport({
  content,
  db,
  now,
  school,
}: {
  content: ImportContent;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const place = findSchoolPlace(school);
  const today = getSchoolDay({ now, timeZone: school.timeZone });
  const existing = await readExistingPeople({ db, grades: listGradeNames(place.stages), today });

  const list = understandList({
    answers: content.answers,
    chosen: content.chosen,
    existing,
    place,
    sheets: content.sheets,
    today: toIsoDay(today),
  });

  return { existing, list, place };
}
