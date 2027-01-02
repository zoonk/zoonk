import "server-only";
import { matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getOldestToFinish } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { hasDueSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { countForTallies } from "./count-for-tallies";
import { countPoints } from "./count-points";
import { countUse } from "./count-use";

const KIND = "tallyResults";

type Owed = { rowIds: string[]; schoolId: string };

type Found = { from: Date; gradeKeys: string[]; subjectIds: string[]; subjectKey: string };

/** What a class's subject is counted with: its grades' other classes in that year, whose own turn this is too. */
async function findSlice(db: SchoolsDb, classSubjectId: string) {
  const [found] = (
    await db.execute<Found>(sql`
    SELECT own.subject_key AS "subjectKey", class.grade_keys AS "gradeKeys",
      array_agg(beside.id) AS "subjectIds",
      date_trunc('month', LEAST(year.starts_on, min((
        SELECT min(given.created_at) FROM assignments given WHERE given.class_subject_id = beside.id
      ))))::date AS "from"
    FROM class_subjects own
      JOIN school_classes class ON class.id = own.class_id
      JOIN school_years year ON year.id = class.year_id
      JOIN school_classes other ON other.year_id = class.year_id AND other.grade_keys <@ class.grade_keys
      JOIN class_subjects beside ON beside.class_id = other.id AND beside.subject_key = own.subject_key
    WHERE own.id = ${classSubjectId}::uuid
    GROUP BY 1, 2, year.starts_on`)
  ).rows;

  if (!found) {
    return null;
  }

  const { subjectIds, ...slice } = found;
  const from = toIsoDay(found.from);
  return { slice: { ...slice, from, oldestEnd: toIsoDay(getOldestToFinish(from)) }, subjectIds };
}

/**
 * Written whole from the answers, so nothing it missed or counted twice stays. A change that's being saved holds
 * its row in what's owed: taking the rows out waits for it, and only then are the answers read.
 */
async function tallyInSchool({
  db,
  rowId,
  school,
}: {
  db: SchoolsDb;
  rowId: string;
  school: SchoolFacts;
}): Promise<void> {
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`tallyResults:${school.id}`}, 0))::text`,
  );

  const found = await findSlice(db, rowId);

  const owed = await db
    .delete(tables.schoolDues)
    .where(
      matching.schoolDues({ kind: KIND, rowId: { in: [rowId, ...(found?.subjectIds ?? [])] } }),
    )
    .returning({ rowId: tables.schoolDues.rowId });

  // Another of its grade's classes had its turn since this one was taken.
  if (found && owed.some((one) => one.rowId === rowId)) {
    const slice = { ...found.slice, now: new Date(), timeZone: school.timeZone };
    await countForTallies(db, slice);
    await countPoints(db, slice);
    await countUse(db, slice);
  }
}

export async function tallyResults({ rowIds, schoolId }: Owed): Promise<void> {
  for (const rowId of rowIds) {
    // oxlint-disable-next-line no-await-in-loop -- A school's counts take turns.
    await workInSchool(schoolId, ({ db, school }) => tallyInSchool({ db, rowId, school }));
  }
}

export function hasResultsToTally(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

const MOST_AT_ONCE = 100;

/** What's owed now, by school. */
export async function takeResultsToTally(now: Date): Promise<Owed[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });

  return [...Map.groupBy(taken, ({ schoolId }) => schoolId)].map(([schoolId, own]) => ({
    rowIds: own.map(({ rowId }) => rowId),
    schoolId,
  }));
}

/** Everything of the years still open, owed once a night: what a change forgot to owe is right again by morning. */
export async function oweAllTallies({
  now,
  schoolIds,
}: {
  now: Date;
  schoolIds: readonly string[];
}): Promise<void> {
  for (const schoolId of schoolIds) {
    // oxlint-disable-next-line no-await-in-loop -- One insert a school.
    await workInSchool(schoolId, ({ db }) =>
      db.execute(sql`
        INSERT INTO school_dues (kind, row_id, due_at)
        SELECT ${KIND}, min(subject.id::text)::uuid, ${now}::timestamp
        FROM class_subjects subject
          JOIN school_classes class ON class.id = subject.class_id
          JOIN school_years year ON year.id = class.year_id
        WHERE year.state = 'open'
        GROUP BY class.year_id, class.grade_keys, subject.subject_key
        ON CONFLICT DO NOTHING`),
    );
  }
}
