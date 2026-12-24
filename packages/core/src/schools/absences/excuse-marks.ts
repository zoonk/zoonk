import "server-only";
import { type Absence } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { findCode, toMeaning } from "../attendance/attendance-codes";
import { listPersonIds } from "../people/person-ids";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { type StoryStep } from "./absence-story";

type OfDay = Pick<Absence, "day" | "personId">;

/** Rolls are held before cases everywhere, and a year that's closing waits or is seen closed. */
export async function holdDayRolls(db: SchoolsDb, { day, personId }: OfDay): Promise<void> {
  const personIds = await listPersonIds(db, personId);

  await db.$queryRaw`
    SELECT roll.id FROM attendance_rolls roll WHERE roll.day = ${day}::date AND roll.expected && ARRAY(
      SELECT enrollment.id FROM enrollments enrollment WHERE enrollment.person_id = ANY(${personIds}::uuid[])
    ) ORDER BY roll.id FOR UPDATE`;

  await db.$queryRaw`
    SELECT year.id FROM school_years year WHERE year.id IN (
      SELECT class.year_id FROM school_classes class JOIN enrollments enrollment ON enrollment.class_id = class.id
      WHERE enrollment.person_id = ANY(${personIds}::uuid[])
    ) ORDER BY year.id FOR SHARE`;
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
    await db.attendanceMark.update({
      data: { code: key, meaning: toMeaning(code) },
      where: { id: markId },
    });

    await db.attendanceRoll.update({ data: { revision: { increment: 1 } }, where: { id: rollId } });
  }
}

const roll = {
  include: { schoolClass: { include: { year: { select: { rules: true, state: true } } } } },
} as const;

/**
 * An illness excuses the day by itself. Answers with the marks it changed and the code each had, or null when
 * a year that's closed can't change, so a person has to read it.
 */
export async function excuseMarks(
  db: SchoolsDb,
  { day, personId }: OfDay,
): Promise<StoryStep["excused"] | null> {
  const marks = await db.attendanceMark.findMany({
    include: { roll },
    where: {
      enrollment: { personId: { in: await listPersonIds(db, personId) } },
      meaning: "unexcused",
      roll: { day },
    },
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

/** Takes back exactly what the family's answers did. A mark a teacher changed since is the teacher's. */
export async function unexcuseMarks(db: SchoolsDb, story: readonly StoryStep[]): Promise<void> {
  const before = new Map(
    story.flatMap(({ excused = [] }) => excused.map(({ code, markId }) => [markId, code])),
  );

  const marks = await db.attendanceMark.findMany({
    include: { roll },
    where: { id: { in: [...before.keys()] } },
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
