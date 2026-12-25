import "server-only";
import { type AttendanceMeaning, sql } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { toInstant } from "../day/school-time";
import { getLessonTime } from "./roll-slots";

type Look = { meaning: AttendanceMeaning; slot: number; takenAt: Date };

const isHere = ({ meaning }: Look) => meaning === "late" || meaning === "present";

/**
 * What a day's rolls come to for one child: the last class that said anything, in the order of the day and not in
 * the order they were saved. One that didn't expect them saw nothing.
 */
export function readLooks<One extends Look>(looks: readonly One[]) {
  const said = looks
    .filter(({ meaning }) => meaning !== "notExpected")
    .toSorted((a, b) => a.slot - b.slot || a.takenAt.getTime() - b.takenAt.getTime());

  const last = said.at(-1) ?? null;

  return {
    /** The first one since a class last had them. */
    firstAway: said[said.findLastIndex((look) => isHere(look)) + 1] ?? null,
    isHere: last !== null && isHere(last),
    last,
    lastHere: said.findLast((look) => isHere(look)) ?? null,
  };
}

export type SeenDay = {
  /** When a class first counted them as away since one last had them. */
  awaySince: Date | null;
  /** Every class that expected them says they didn't have to come. */
  isExcepted: boolean;
  isHere: boolean;
  /** The attendance that spoke last. */
  roll: { classId: string; slot: number } | null;
  /** The last thing a class said, when it's that they're away. */
  isAway: "known" | "unknown" | null;
  /** Their own class, and not a support group they also go to. */
  isOwnClass: boolean;
  /** When a class last had them. */
  lastSeenAt: Date | null;
};

type Row = Look & { classId: string; kind: string; personId: string };

/** One school day of these children, by the id each is kept under now, from every class that took attendance. */
export async function readSeenDays({
  before = null,
  day,
  db,
  personIds,
  timeZone,
}: {
  /** Only what came before this class took it, or what another says of the same time. */
  before?: { classId: string; slot: number } | null;
  day: Date;
  db: SchoolsDb;
  personIds: readonly string[];
  timeZone: string;
}): Promise<Map<string, SeenDay>> {
  const rows = (
    await db.execute<Row>(sql`
    SELECT COALESCE(person.merged_into_id, person.id) AS "personId", enrollment.kind::text AS kind, roll.slot,
      roll.class_id AS "classId", roll.taken_at AS "takenAt", COALESCE(mark.meaning::text, 'present') AS meaning
    FROM school_people person
      JOIN enrollments enrollment ON enrollment.person_id = person.id
      JOIN attendance_rolls roll ON roll.class_id = enrollment.class_id AND roll.day = ${day}::date
        AND enrollment.id = ANY(roll.expected)
      LEFT JOIN attendance_marks mark ON mark.roll_id = roll.id AND mark.enrollment_id = enrollment.id
    WHERE (person.id = ANY(${sql.param([...personIds])}::uuid[]) OR person.merged_into_id = ANY(${sql.param([...personIds])}::uuid[]))
      AND (${before === null} OR roll.slot < ${before?.slot ?? 0}::int
        OR (roll.slot = ${before?.slot ?? 0}::int AND roll.class_id <> ${before?.classId ?? null}::uuid))`)
  ).rows;

  const toSeenAt = ({ slot, takenAt }: Row) => {
    const time = getLessonTime(slot);
    return time ? toInstant({ day: toIsoDay(day), time, timeZone }) : takenAt;
  };

  return new Map(
    [...Map.groupBy(rows, ({ personId }) => personId)].map(([personId, own]) => {
      const { firstAway, isHere: isIn, last, lastHere } = readLooks(own);
      const away = last?.meaning === "excused" ? "known" : "unknown";

      return [
        personId,
        {
          awaySince: firstAway?.takenAt ?? null,
          isAway: last && !isIn ? away : null,
          isExcepted: last === null,
          isHere: isIn,
          isOwnClass: last?.kind === "main",
          lastSeenAt: lastHere && toSeenAt(lastHere),
          roll: last && { classId: last.classId, slot: last.slot },
        },
      ];
    }),
  );
}
