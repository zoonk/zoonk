import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { findPlace } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { readExistingPeople } from "./existing-people";
import { type ImportContent } from "./import-content";
import { understandList } from "./understand-list";

function getPlace({ place, settings }: SchoolFacts) {
  return findPlace({ changes: settings.place, code: place });
}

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
  const place = getPlace(school);
  const existing = await readExistingPeople({ db, grades: listGradeNames(place.stages) });

  const list = understandList({
    answers: content.answers,
    chosen: content.chosen,
    existing,
    place,
    sheets: content.sheets,
    today: getSchoolDay({ now, timeZone: school.timeZone }).toISOString().slice(0, 10),
  });

  return { existing, list, place };
}
