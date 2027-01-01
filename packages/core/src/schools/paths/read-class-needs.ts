import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolActor } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { readTheirAreas } from "../day/their-subjects";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { listToLearn, readSkillLevels } from "../skills/read-skill-levels";
import { type PlacedStanding, placeInSubjects } from "../skills/read-skill-subjects";
import { isRunning, readPaths } from "./read-paths";

type Asked = {
  actor: Pick<SchoolActor, "personId">;
  classId: string;
  db: SchoolsDb;
  now: Date;
  /** Everybody in the class when it's left out. */
  personIds?: readonly string[];
  school: SchoolFacts;
  teaches: boolean;
};

/** What a class's students don't know yet in the subjects somebody sees, and the paths they were given. */
export async function readClassNeeds({
  actor,
  classId,
  db,
  now,
  personIds,
  school,
  teaches,
}: Asked) {
  const { subjects, year, ...schoolClass } = foundRow(
    await db.query.schoolClasses.findFirst({
      where: { id: classId },
      with: { subjects: { orderBy: { id: "asc" } }, year: true },
    }),
  );

  const rules = yearRulesSchema.parse(year.rules);
  const theirs = await readTheirAreas({ classId, db, now, personId: actor.personId, school });

  const [isTheirs, isGiven] = [
    theirs({ area: "learning" }),
    theirs({ action: "change", area: "work" }),
  ];

  const inClass = await listClassmates({
    db,
    school,
    where: inClassNow({ classId, now, timeZone: school.timeZone, year }),
  });

  const students = personIds
    ? inClass.filter(({ personId }) => personIds.includes(personId))
    : inClass;

  const own = orderSubjects(subjects, rules).filter(({ id }) => isTheirs(id));
  const idOf = new Map(own.map(({ id, subjectKey }) => [subjectKey, id]));

  const levels = await readSkillLevels({
    db,
    now,
    personIds: students.map(({ personId }) => personId),
    school,
    teaches,
  });

  const placed = await placeInSubjects({
    db,
    // What somebody knows needs no path, and is most of what a class was asked.
    standings: levels.filter(({ level }) => level === "needsHand" || level === "gettingThere"),
    yearId: year.id,
  });

  const paths = await readPaths({
    classId,
    db,
    enrollmentIds: students.map(({ enrollmentId }) => enrollmentId),
  });

  return {
    isYearOpen: year.state === "open",
    paths: paths.filter(({ classSubjectId }) => own.some(({ id }) => id === classSubjectId)),
    rules,
    schoolClass,
    standings: placed.flatMap((standing) => {
      const classSubjectId = idOf.get(standing.subjectKey);
      return classSubjectId ? [{ ...standing, classSubjectId }] : [];
    }),
    students,
    subjects: own.map((subject) => ({ ...subject, mayGive: isGiven(subject.id) })),
  };
}

export type ClassNeeds = Awaited<ReturnType<typeof readClassNeeds>>;
export type ClassStanding = PlacedStanding & { classSubjectId: string };

/**
 * What each student would work on next, one thing in each subject: what needs a hand first, and of two alike what they
 * were asked about last. Nobody gets a second path in a subject where one is still open.
 */
export function listGoals({
  isFor = () => true,
  needs: { paths, standings, students, subjects },
}: {
  isFor?: (standing: ClassStanding) => boolean;
  needs: Pick<ClassNeeds, "paths" | "standings" | "students" | "subjects">;
}): ClassStanding[] {
  const open = new Set(
    paths
      .filter((path) => isRunning(path))
      .map(({ classSubjectId, enrollmentId }) => `${enrollmentId}:${classSubjectId}`),
  );

  return students.flatMap(({ enrollmentId, personId }) =>
    subjects.flatMap(({ id, mayGive }) => {
      const mine = standings.filter(
        (standing) =>
          standing.personId === personId && standing.classSubjectId === id && isFor(standing),
      );

      return mayGive && !open.has(`${enrollmentId}:${id}`) ? listToLearn(mine).slice(0, 1) : [];
    }),
  );
}
