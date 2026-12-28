import "server-only";
import { asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { type PlanPlace, holdSession, readPlannedClass, swapPlaces } from "./plan-place";

type Placed = PlanPlace & { gradeKey: string | null; id: string; state: string };

const toKey = ({ day, slot }: PlanPlace) => `${day} ${slot}`;

/**
 * Where each plan goes, in the order they were: to its own time while the class still meets then, or the first one
 * from its day on. One that comes later waits for the one before it, so what a class learns first stays first.
 */
export function findNewPlaces({
  sessions,
  times,
}: {
  /** One grade's, in order. What was taught or skipped stays where it is. */
  sessions: readonly Placed[];
  times: readonly PlanPlace[];
}): Map<string, PlanPlace> {
  const fixed = new Set(
    sessions.filter(({ state }) => state !== "planned").map((session) => toKey(session)),
  );

  const places = new Map<string, PlanPlace>();
  let next = 0;

  for (const { day, id, slot, state } of sessions) {
    const own = times.findIndex(
      (time) => time.day > day || (time.day === day && time.slot >= slot),
    );

    const from = Math.max(next, own === -1 ? times.length : own);
    const at = times.findIndex((time, index) => index >= from && !fixed.has(toKey(time)));
    const to = times[at];

    if (state === "planned" && to) {
      places.set(id, { day: to.day, slot: to.slot });
      next = at + 1;
    }
  }

  return places;
}

/** A class moved to other hours takes its plans along. With no time left in the year one stays, and the week still shows it. */
export async function followTimetable({
  classSubjectId,
  db,
  today,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  today: Date;
}): Promise<void> {
  const rows = await db.query.classSessions.findMany({
    columns: { day: true, gradeKey: true, id: true, slot: true, state: true },
    orderBy: (row) => [asc(row.day), asc(row.slot)],
    where: {
      OR: [{ itemIds: { ne: [] } }, { state: { ne: "planned" } }],
      classSubjectId,
      day: { gte: today },
    },
  });

  if (rows.length === 0) {
    return;
  }

  const sessions = rows.map(({ day, ...row }) => ({ ...row, day: toIsoDay(day) }));

  const {
    classDays: { calendar, rules },
    subject: { meets },
  } = await readPlannedClass({ classSubjectId, db });

  const times = calendar
    .filter(({ date }) => date >= toIsoDay(today))
    .flatMap(({ date }) =>
      listMeetings({ calendar, date, meets, rules }).map((_, index) => ({
        day: date,
        slot: index + 1,
      })),
    );

  for (const [gradeKey, ofGrade] of Map.groupBy(sessions, (session) => session.gradeKey)) {
    const now = new Map(ofGrade.map(({ day, id, slot }) => [id, { day, slot }]));

    // One transaction has one connection. Whatever is in a place steps into the one it frees, until its own turn.
    for (const [id, to] of findNewPlaces({ sessions: ofGrade, times })) {
      const from = now.get(id);

      if (from && toKey(from) !== toKey(to)) {
        // oxlint-disable-next-line no-await-in-loop -- See above.
        const other = await holdSession({ classSubjectId, db, gradeKey, place: to });
        // oxlint-disable-next-line no-await-in-loop -- See above.
        await swapPlaces({ db, from, otherId: other.id, sessionId: id, to });
        now.set(id, to).set(other.id, from);
      }
    }
  }
}
