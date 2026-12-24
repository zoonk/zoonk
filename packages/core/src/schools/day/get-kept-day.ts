import "server-only";
import { getSchoolReader } from "../access/reader";
import { getRoll } from "../attendance/get-attendance";
import { type Roll } from "../attendance/see-roll";
import { getToday } from "./get-day";
import { type Today } from "./list-today";

/** What a teacher's phone keeps for a day with no signal. */
export type KeptDay = {
  /** Who the phone keeps it for: their ids at each of their schools. */
  personIds: string[];
  rolls: Roll[];
  today: Today;
};

/** First names only, and nothing about anyone's health or what a family said. */
function toKept(roll: Roll): Roll {
  return {
    ...roll,
    students: roll.students.map((student) => ({
      ...student,
      alerts: [],
      name: { ...student.name, full: student.name.short },
      told: null,
    })),
  };
}

/**
 * Today's classes, and their attendance where it's taken. Null for anyone who teaches none today, whose phone
 * then keeps nothing.
 */
export async function getKeptDay(): Promise<KeptDay | null> {
  const [answer, reader] = await Promise.all([getToday(), getSchoolReader()]);

  if (answer.status !== "ready" || !reader) {
    return null;
  }

  const today = { ...answer.data, fixedTests: [], newcomers: [], toCheck: [] };

  const asked = new Map(
    today.meetings.flatMap(({ classId, day, roll }) =>
      roll ? [[`${classId}:${roll.slot}`, { classId, day, slot: roll.slot }] as const] : [],
    ),
  );

  if (today.meetings.length === 0) {
    return null;
  }

  const rolls = await Promise.all([...asked.values()].map((place) => getRoll(place)));

  return {
    personIds: reader.caller.places.map(({ personId }) => personId),
    rolls: rolls.flatMap((roll) => (roll.status === "ready" ? [toKept(roll.data)] : [])),
    today,
  };
}
