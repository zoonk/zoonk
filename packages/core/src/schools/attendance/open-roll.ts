import "server-only";
import { type AttendanceRoll, type Filter, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { openReceipt } from "../access/receipts";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type ClassDays } from "../day/read-class";
import { inClassOn, listClassmates } from "./expected-students";
import { type RollMark, type SeenRoll, pickReason } from "./merge-marks";
import { readStarts } from "./start-codes";

const MOST_STUDENTS = 200;

export const marksSchema = z
  .array(
    z
      .strictObject({ code: z.string().min(1), enrollmentId: uuidSchema() })
      .meta({ id: "RollMark" }),
  )
  .max(MOST_STUDENTS);

export const seenSchema = z.strictObject({
  marks: marksSchema,
  revision: z.int().min(0),
  /** Everyone the screen showed. Nobody else is counted. */
  students: z.array(uuidSchema()).max(MOST_STUDENTS),
});
type Seen = z.output<typeof seenSchema>;

/** By the name a phone may keep, since attendance waits on one. */
const unseenSchema = z.object({ enrollmentId: z.string(), name: z.string() });

export const savedSchema = z.object({
  here: z.int(),
  /** Someone was in class earlier that day and isn't now, so the office hears at once. */
  isRinging: z.boolean(),
  marks: marksSchema,
  of: z.int(),
  revision: z.int(),
  /** Who's in the class today and was never on the teacher's screen, to ask about by name. */
  unseen: z.array(unseenSchema),
});

type RollPlace = { classId: string; classSubjectId: string | null; day: Date; slot: number };

/** The phone's own clock, unless it says a day that isn't the roll's or an hour that hasn't come. */
export function toTakenAt({
  day,
  now,
  school,
  takenAt,
}: {
  day: Date;
  now: Date;
  school: SchoolFacts;
  takenAt: string;
}) {
  const said = new Date(takenAt);

  const isOnDay =
    getSchoolDay({ now: said, timeZone: school.timeZone }).getTime() === day.getTime();

  return isOnDay && said < now ? said : now;
}

/**
 * What a first save didn't know. It says nothing about whoever joined the class since the screen was drawn, nor about
 * whoever turned out to be missing since, when the teacher left them as here without having been told. Whoever the
 * teacher only said was away keeps the reason their family gave.
 */
async function readUntold({
  classId,
  db,
  mine,
  rules,
  school,
  seen,
  slot,
  students,
  day,
}: {
  classId: string;
  day: Date;
  db: SchoolsDb;
  mine: readonly RollMark[];
  rules: ClassDays["rules"];
  school: SchoolFacts;
  seen: Seen;
  slot: number;
  students: Awaited<ReturnType<typeof listClassmates>>;
}): Promise<{ reasons: RollMark[]; uncounted: Set<string> }> {
  const { timeZone } = school;
  const personIds = students.map(({ personId }) => personId);
  const startOf = await readStarts({ classId, day, db, personIds, rules, slot, timeZone });
  const shown = new Set(seen.students);

  const wasMarked = new Set(seen.marks.map(({ enrollmentId }) => enrollmentId));
  const marked = new Map(mine.map(({ code, enrollmentId }) => [enrollmentId, code]));

  const starts = students.flatMap(({ enrollmentId, personId }) => {
    const { code } = startOf(personId);
    return code && !wasMarked.has(enrollmentId) ? [{ code, enrollmentId }] : [];
  });

  const leftAsHere = new Set(
    starts.flatMap(({ enrollmentId }) => (marked.has(enrollmentId) ? [] : [enrollmentId])),
  );

  return {
    reasons: starts.filter(
      ({ code, enrollmentId }) =>
        pickReason({
          codes: rules.attendance.codes,
          mine: marked.get(enrollmentId) ?? null,
          theirs: code,
        }) === code,
    ),
    uncounted: new Set(
      students.flatMap(({ enrollmentId }) =>
        shown.has(enrollmentId) && !leftAsHere.has(enrollmentId) ? [] : [enrollmentId],
      ),
    ),
  };
}

/** The roll, held until the change is saved. The first to take it makes it, and everyone after changes that one. */
export async function openRoll({
  db,
  personId,
  place,
  takenAt,
}: {
  db: SchoolsDb;
  personId: string;
  place: RollPlace;
  takenAt: Date;
}): Promise<{ isNew: boolean; roll: AttendanceRoll }> {
  const { classId, day, slot } = place;
  const key = { classId, day: { eq: day }, slot } satisfies Filter<"attendanceRolls">;

  const count =
    (
      await db
        .insert(tables.attendanceRolls)
        .values({ ...place, takenAt, takenById: personId })
        .onConflictDoNothing()
    ).rowCount ?? 0;

  await db.execute(sql`
    SELECT id FROM attendance_rolls
    WHERE class_id = ${classId}::uuid AND day = ${day}::date AND slot = ${slot} FOR UPDATE`);

  return {
    isNew: count === 1,
    roll: foundRow(await db.query.attendanceRolls.findFirst({ where: key })),
  };
}

/**
 * What this phone knew when the teacher tapped "Done". One of its own saves may have got here without the phone
 * hearing so, which only that save's receipt can say: the same marks may be a colleague's.
 */
export async function readSeen({
  db,
  earlier,
  personId,
  seen,
}: {
  db: SchoolsDb;
  earlier: readonly string[];
  personId: string;
  seen: Seen;
}): Promise<SeenRoll> {
  const receipts = await db.query.schoolReceipts.findMany({
    where: { capability: "takeAttendance", key: { in: [...earlier] }, outcome: "done", personId },
  });

  const own = receipts
    .map((receipt) => savedSchema.parse(openReceipt(receipt)))
    .toSorted((a, b) => a.revision - b.revision)
    .at(-1);

  return own && own.revision > seen.revision ? own : seen;
}

/**
 * Whom the roll is about once this is saved, who in the class today the teacher hasn't been asked about, and the
 * reasons families gave that their screen didn't show.
 */
export async function readExpected({
  isNew,
  isToday,
  mine,
  roll: { classId, day, expected: counted, slot },
  seen,
  ...given
}: Pick<Parameters<typeof readUntold>[0], "db" | "mine" | "rules" | "school" | "seen"> & {
  isNew: boolean;
  isToday: boolean;
  roll: AttendanceRoll;
}): Promise<{ expected: string[]; reasons: RollMark[]; unseen: z.output<typeof unseenSchema>[] }> {
  const { db, school } = given;
  const students = await listClassmates({ db, school, where: inClassOn({ classId, day }) });
  const shown = new Set(seen.students);

  const { reasons, uncounted } = isNew
    ? await readUntold({ ...given, classId, day, mine, seen, slot, students })
    : { reasons: [], uncounted: new Set<string>() };

  const seenNow = students
    .map(({ enrollmentId }) => enrollmentId)
    .filter((id) => shown.has(id) && !uncounted.has(id));

  const expected = [...new Set([...counted, ...seenNow])];

  return {
    expected,
    reasons,
    unseen: students
      .filter(({ enrollmentId }) => (isNew || isToday) && !expected.includes(enrollmentId))
      .map(({ enrollmentId, name }) => ({ enrollmentId, name: name.kept })),
  };
}
