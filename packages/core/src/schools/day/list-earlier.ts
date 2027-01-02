import "server-only";
import { desc } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { type SchoolReach } from "../access/reach";
import { type makeDayMeetings } from "./day-meetings";
import { type TaughtSubject } from "./taught-subjects";

/** Past a week off, whoever was there is nobody's to remember anymore. */
const DAYS_TO_TAKE = 6;
/** A note older than this is about a class nobody is in the middle of. */
const DAYS_OF_NOTES = 30;

export const untakenRollSchema = z
  .object({
    classId: z.string(),
    className: z.string(),
    day: z.iso.date(),
    schoolId: z.string(),
    slot: z.int(),
  })
  .meta({ id: "UntakenRoll" });
type UntakenRoll = z.output<typeof untakenRollSchema>;

type DayOf = (schoolId: string) => string;

/**
 * The last attendance each class still owes from the days before, which nobody else reminds its teacher of. Only of a
 * class that took it before that day, since a school may take it another way, and of days that were theirs.
 */
export async function listUntaken({
  dayOf,
  listOn,
  reach,
  taught,
}: {
  dayOf: DayOf;
  listOn: ReturnType<typeof makeDayMeetings>["listOn"];
  reach: SchoolReach;
  taught: readonly TaughtSubject[];
}): Promise<UntakenRoll[]> {
  const taking = taught.filter(({ mayTake }) => mayTake);

  if (taking.length === 0) {
    return [];
  }

  const [first = ""] = taking.map(({ school }) => dayOf(school.id)).toSorted();

  const rolls = await reach.attendanceRolls.findMany({
    columns: { classId: true, day: true, slot: true },
    where: {
      classId: { in: [...new Set(taking.map(({ subject }) => subject.classId))] },
      day: { gte: parseIsoDay(addIsoDays({ day: first, days: -DAYS_OF_NOTES })) },
    },
  });

  const taken = new Set(
    rolls.map(({ classId, day, slot }) => `${classId}:${toIsoDay(day)}:${slot}`),
  );

  const sinceOf = (classId: string) =>
    taking
      .filter(({ subject }) => subject.classId === classId)
      .map(({ since }) => since ?? "")
      .toSorted()[0] ?? "";

  const owed = Array.from({ length: DAYS_TO_TAKE }, (_, index) => index + 1)
    .flatMap((days) => listOn((schoolId) => addIsoDays({ day: dayOf(schoolId), days: -days })))
    .flatMap(({ classId, className, day, rollSlot: slot, schoolId }) =>
      slot !== null &&
      day >= sinceOf(classId) &&
      !taken.has(`${classId}:${day}:${slot}`) &&
      rolls.some((roll) => roll.classId === classId && toIsoDay(roll.day) < day)
        ? [{ classId, className, day, schoolId, slot }]
        : [],
    );

  return owed.filter(
    ({ classId }, index) => owed.findIndex((one) => one.classId === classId) === index,
  );
}

/** What each subject's last class left written for the next one, by the subject. */
export async function readNotes({
  dayOf,
  reach,
  taught,
}: {
  dayOf: DayOf;
  reach: SchoolReach;
  taught: readonly TaughtSubject[];
}): Promise<ReadonlyMap<string, string>> {
  const [first] = taught.map(({ school }) => dayOf(school.id)).toSorted();

  const over = first
    ? await reach.classSessions.findMany({
        columns: { classSubjectId: true, note: true },
        orderBy: (row) => [desc(row.day), desc(row.slot)],
        where: {
          classSubjectId: { in: taught.map(({ subject }) => subject.id) },
          day: { gte: parseIsoDay(addIsoDays({ day: first, days: -DAYS_OF_NOTES })) },
          state: { ne: "planned" },
        },
      })
    : [];

  const lastOf = Map.groupBy(over, ({ classSubjectId }) => classSubjectId);

  return new Map(
    [...lastOf].flatMap(([id, [last]]) => (last?.note ? [[id, last.note] as const] : [])),
  );
}
