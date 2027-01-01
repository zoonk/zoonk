import "server-only";
import { type SchoolAction } from "../access/areas";
import { type SchoolActor } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readTheirSubjects } from "../day/their-subjects";
import { findPlace } from "../places/find-place";
import { orderSubjects } from "../places/subject-order";
import { type YearRules } from "../places/year-schema";
import { readClassToGive } from "../work/given-to";
import { findStages, isEarlyWriter } from "./early-writing";

type Asked = {
  /** What they're here for: `change` for whoever writes a stage down. */
  action: SchoolAction;
  actor: Pick<SchoolActor, "personId">;
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
};

/** The subject of a class its children learn to write in, and the stages of the language they write in. */
export function findEarlyWriting<Subject extends { id: string; subjectKey: string }>({
  isTheirs,
  rules,
  school,
  subjects,
}: {
  isTheirs: (subjectId: string) => boolean;
  rules: Pick<YearRules, "languages" | "subjects">;
  school: Pick<SchoolFacts, "place" | "settings">;
  subjects: readonly Subject[];
}) {
  const place = findPlace({ changes: school.settings.place, code: school.place });
  const [language = "en"] = rules.languages;
  const found = findStages({ language, place });

  const subject = orderSubjects(subjects, rules).find(
    ({ id, subjectKey }) => place.earlyWriting.subjects.includes(subjectKey) && isTheirs(id),
  );

  return found && subject ? { ...found, language, subject } : null;
}

/**
 * A class with children learning to write, the subject they learn it in and the stages of the language they write
 * in. Null for a class with none, and for whoever doesn't teach that subject there.
 */
export async function readEarlyClass({ action, actor, classId, db, now, school }: Asked) {
  const given = await readClassToGive({ classId, db, now, school });
  const early = given.enrollments.filter(({ gradeKey }) => isEarlyWriter(given.ageOf(gradeKey)));

  if (early.length === 0) {
    return null;
  }

  const subjects = await db.query.classSubjects.findMany({
    orderBy: { id: "asc" },
    where: { classId },
  });

  const isTheirs = await readTheirSubjects({
    action,
    area: "work",
    classId,
    db,
    now,
    personId: actor.personId,
    school,
  });

  const found = findEarlyWriting({ isTheirs, rules: given.rules, school, subjects });
  return found ? { ...found, enrollments: early, given } : null;
}
