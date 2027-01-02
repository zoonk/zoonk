import "server-only";
import { sql } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassNow, inClassOn, listClassmates } from "../attendance/expected-students";
import { findFollowed } from "../classes/find-followed";
import { readClassInYear } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { type Followed, toFollowed } from "../library/skill-codes";
import { findCurrentTerm, getTermSpan } from "../marks/term-days";
import { listRecords } from "../people/person-ids";
import { type Localized } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { type YearRules } from "../places/year-schema";
import { type SkillStanding } from "../skills/read-skill-levels";
import { readLevelsInSubjects } from "../skills/read-skill-subjects";
import { type Classmates, type Piece, dayOf, listGiven, readPieces } from "./read-pieces";

type Term = YearRules["terms"][number];

export type ClassTerm = {
  className: string;
  gradeKeys: string[];
  languages: string[];
  /** The newest first. */
  pieces: Piece[];
  /** What was asked about this term, in the first of these subjects that asked it. */
  skills: { classSubjectId: string; skillId: string }[];
  /** Where each student stood on those at the term's end, or stands now. Only whoever was asked in it. */
  standings: SkillStanding[];
  /** Whoever was in the class on the term's last day, or is now. */
  students: Classmates;
  /** With what each of the class's grades follows in it. */
  subjects: { followed: ReadonlyMap<string, Followed>; id: string; key: string; name: Localized }[];
  term: Term;
  /** The ones that began, first to last. */
  terms: Term[];
  timeZone: string;
};

/** The term somebody asked for, or the last one the class was given anything in, which a new term isn't yet. */
function pickTerm({
  asked,
  days,
  terms,
}: {
  asked: string | null;
  days: readonly string[];
  terms: readonly Term[];
}): Term | undefined {
  return (
    terms.find(({ key }) => key === asked) ??
    terms.findLast(({ key }) =>
      days.some((day) => findCurrentTerm({ terms, today: day })?.key === key),
    ) ??
    terms.at(-1)
  );
}

/** When the school's next year begins. Null while it has none. */
async function findNextYear({
  db,
  endsOn,
  timeZone,
}: {
  db: SchoolsDb;
  endsOn: Date;
  timeZone: string;
}): Promise<Date | null> {
  const next = await db.query.schoolYears.findFirst({
    columns: { startsOn: true },
    orderBy: { startsOn: "asc" },
    where: { startsOn: { gt: endsOn } },
  });

  return next ? toInstant({ day: toIsoDay(next.startsOn), time: "00:00", timeZone }) : null;
}

/** The skills a class was asked about in a stretch of days, and the subject that asked. */
async function listAskedSkills({
  after,
  classSubjectIds,
  db,
  from,
  personIds,
}: {
  /** Null while nothing came after it. */
  after: Date | null;
  classSubjectIds: string[];
  db: SchoolsDb;
  from: Date;
  personIds: string[];
}): Promise<ClassTerm["skills"]> {
  const records = await listRecords(db, personIds);

  const { rows } = await db.execute<ClassTerm["skills"][number]>(sql`
    SELECT DISTINCT given.class_subject_id AS "classSubjectId", own.skill_id AS "skillId"
    FROM assignments given CROSS JOIN LATERAL (
      SELECT DISTINCT answer.skill_id FROM work_answers answer
      WHERE answer.assignment_id = given.id AND answer.skill_id IS NOT NULL
        AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
        AND answer.answered_at >= ${from}::timestamp
        AND (${after}::timestamp IS NULL OR answer.answered_at < ${after}::timestamp)
        AND answer.person_id = ANY (${sql.param(records.map(({ id }) => id))}::uuid[])
    ) own
    WHERE given.class_subject_id = ANY (${sql.param(classSubjectIds)}::uuid[])`);

  return [...Map.groupBy(rows, ({ skillId }) => skillId).values()].flatMap((same) =>
    same
      .toSorted(
        (a, b) =>
          classSubjectIds.indexOf(a.classSubjectId) - classSubjectIds.indexOf(b.classSubjectId),
      )
      .slice(0, 1),
  );
}

/**
 * Everything a class did in one term: what it was given, who did it, and what its students know of what it asked. A
 * page counts it, and a file lists it. Every number of it is of that term and of whoever was in the class then.
 */
export async function readClassTerm({
  classId,
  db,
  isTheirs,
  now,
  school,
  seesSkillsOf,
  subjectId,
  teaches,
  termKey,
  withScores = false,
}: {
  classId: string;
  db: SchoolsDb;
  /** Whether a subject of the class is this person's. */
  isTheirs: (classSubjectId: string) => boolean;
  now: Date;
  school: SchoolFacts;
  /** Whether they may see what students know in one of them. */
  seesSkillsOf: (classSubjectId: string) => boolean;
  /** One of the class's subjects. Every one of theirs when it's left out. */
  subjectId: string | null;
  teaches: boolean;
  /** The last one with any work when nobody says. */
  termKey: string | null;
  /** How each did too, which a page never says. */
  withScores?: boolean;
}): Promise<ClassTerm | null> {
  const {
    gradeKeys,
    name: className,
    rules,
    subjects: all,
    year,
  } = await readClassInYear({ classId, db });

  const { timeZone } = school;
  const today = toIsoDay(getSchoolDay({ now, timeZone }));
  const terms = rules.terms.filter(({ starts }) => starts <= today);

  const subjects = orderSubjects(all, rules)
    .filter(({ id }) => isTheirs(id))
    .map((subject) => ({
      followed: new Map(
        gradeKeys.map((gradeKey) => {
          const curriculum = findFollowed({ gradeKey, rules, subject });
          return [gradeKey, toFollowed({ curriculum, gradeKey, rules })];
        }),
      ),
      id: subject.id,
      key: subject.subjectKey,
      name: rules.subjects.find(({ key }) => key === subject.subjectKey)?.name ?? {
        en: subject.subjectKey,
      },
    }));

  const asked = subjects.filter(({ id }) => !subjectId || id === subjectId).map(({ id }) => id);
  const given = await listGiven({ classSubjectIds: asked, db, now });

  const term = pickTerm({
    asked: termKey,
    days: given.map((one) => dayOf(one, timeZone)),
    terms: terms.length > 0 ? terms : rules.terms.slice(0, 1),
  });

  if (!term) {
    return null;
  }

  // The days between two terms are of the one that just ended, as its marks are, and so is what comes after the last, until
  // another year begins.
  const next = terms[terms.indexOf(term) + 1];
  const termOf = (day: string) => findCurrentTerm({ terms: rules.terms, today: day });

  const students = await listClassmates({
    db,
    school,
    where: next
      ? inClassOn({ classId, day: parseIsoDay(term.ends) })
      : inClassNow({ classId, now, timeZone, year }),
  });

  const pieces = await readPieces({
    db,
    given: given.filter((one) => termOf(dayOf(one, timeZone))?.key === term.key),
    now,
    school,
    students,
    teaches,
    withScores,
  });

  const { from } = getTermSpan({ term, timeZone });

  const after = next
    ? getTermSpan({ term: next, timeZone }).from
    : await findNextYear({ db, endsOn: year.endsOn, timeZone });

  const personIds = students.map(({ personId }) => personId);

  const seen = asked.filter((id) => seesSkillsOf(id));

  const skills = await listAskedSkills({ after, classSubjectIds: seen, db, from, personIds });

  const standings = await readLevelsInSubjects({
    classSubjectIds: seen,
    db,
    now,
    personIds,
    school,
    skillIds: skills.map(({ skillId }) => skillId),
    teaches,
    until: after,
  });

  return {
    className,
    gradeKeys,
    languages: rules.languages,
    pieces,
    skills,
    standings: standings.filter(({ answeredAt }) => answeredAt >= from),
    students,
    subjects,
    term,
    terms,
    timeZone,
  };
}
