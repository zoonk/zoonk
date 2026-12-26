import "server-only";
import { type Absence, eq, foundRow, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { findCode, toMeaning } from "../attendance/attendance-codes";
import { listPersonIds } from "../people/person-ids";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { type StoryStep } from "./absence-story";

type OfDay = Pick<Absence, "day" | "personId">;

/** Rolls are held before cases everywhere, and a year that's closing waits or is seen closed. */
export async function holdDayRolls(db: SchoolsDb, { day, personId }: OfDay): Promise<void> {
  const personIds = await listPersonIds(db, personId);

  await db.execute(sql`
    SELECT roll.id FROM attendance_rolls roll WHERE roll.day = ${day}::date AND roll.expected && ARRAY(
      SELECT enrollment.id FROM enrollments enrollment WHERE enrollment.person_id = ANY(${sql.param(personIds)}::uuid[])
    ) ORDER BY roll.id FOR UPDATE`);

  await db.execute(sql`
    SELECT year.id FROM school_years year WHERE year.id IN (
      SELECT class.year_id FROM school_classes class JOIN enrollments enrollment ON enrollment.class_id = class.id
      WHERE enrollment.person_id = ANY(${sql.param(personIds)}::uuid[])
    ) ORDER BY year.id FOR SHARE`);
}

/** A phone that still has the roll open learns that it's behind. */
async function saveCode(
  db: SchoolsDb,
  {
    code: key,
    markId,
    rollId,
    rules,
  }: { code: string; markId: string; rollId: string; rules: YearRules },
): Promise<void> {
  const code = rules.attendance.codes.find((one) => one.key === key);

  if (code) {
    foundRow(
      await db
        .update(tables.attendanceMarks)
        .set({ code: key, meaning: toMeaning(code) })
        .where(eq(tables.attendanceMarks.id, markId))
        .returning({ id: tables.attendanceMarks.id }),
    );

    foundRow(
      await db
        .update(tables.attendanceRolls)
        .set({ revision: sql`${tables.attendanceRolls.revision} + 1` })
        .where(eq(tables.attendanceRolls.id, rollId))
        .returning({ id: tables.attendanceRolls.id }),
    );
  }
}

const WITH_ROLL = {
  roll: { with: { schoolClass: { with: { year: { columns: { rules: true, state: true } } } } } },
} as const;

/**
 * An illness excuses the day by itself. Answers with the marks it changed and the code each had, or null when
 * a year that's closed can't change, so a person has to read it.
 */
export async function excuseMarks(
  db: SchoolsDb,
  { day, personId }: OfDay,
): Promise<StoryStep["excused"] | null> {
  const marks = await db.query.attendanceMarks.findMany({
    where: {
      enrollment: { personId: { in: await listPersonIds(db, personId) } },
      meaning: "unexcused",
      roll: { day: { eq: day } },
    },
    with: WITH_ROLL,
  });

  if (marks.some((mark) => mark.roll.schoolClass.year.state === "closed")) {
    return null;
  }

  const changed: NonNullable<StoryStep["excused"]> = [];

  for (const { code, id: markId, roll: taken } of marks) {
    const rules = yearRulesSchema.parse(taken.schoolClass.year.rules);
    const excused = findCode(rules, "excused");

    if (excused) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveCode(db, { code: excused.key, markId, rollId: taken.id, rules });
      changed.push({ code, markId });
    }
  }

  return changed;
}

/**
 * The marks that started as excused because the family had said "sick" already, and that `story` doesn't have yet.
 * Written down as if the answer had excused them, they're taken back with it.
 */
export async function listStartedExcused(
  db: SchoolsDb,
  { day, personId, story }: OfDay & { story: readonly StoryStep[] },
): Promise<NonNullable<StoryStep["excused"]>> {
  const known = new Set(story.flatMap(({ excused = [] }) => excused.map(({ markId }) => markId)));

  const marks = await db.query.attendanceMarks.findMany({
    where: {
      enrollment: { personId: { in: await listPersonIds(db, personId) } },
      meaning: "excused",
      roll: { day: { eq: day } },
    },
    with: WITH_ROLL,
  });

  return marks.flatMap(({ code, id: markId, roll: taken }) => {
    const rules = yearRulesSchema.parse(taken.schoolClass.year.rules);
    const was = findCode(rules, "unexcused");
    const isOurs = code === findCode(rules, "excused")?.key && !known.has(markId);
    return isOurs && was ? [{ code: was.key, markId }] : [];
  });
}

/** Takes back exactly what the family's answers did. A mark a teacher changed since is the teacher's. */
export async function unexcuseMarks(db: SchoolsDb, story: readonly StoryStep[]): Promise<void> {
  const before = new Map(
    story.flatMap(({ excused = [] }) => excused.map(({ code, markId }) => [markId, code])),
  );

  const marks = await db.query.attendanceMarks.findMany({
    where: { id: { in: [...before.keys()] } },
    with: WITH_ROLL,
  });

  for (const { code, id: markId, roll: taken } of marks) {
    const { rules: saved, state } = taken.schoolClass.year;
    const rules = yearRulesSchema.parse(saved);
    const was = before.get(markId);

    if (was && state !== "closed" && code === findCode(rules, "excused")?.key) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveCode(db, { code: was, markId, rollId: taken.id, rules });
    }
  }
}
