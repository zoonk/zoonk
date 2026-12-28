import "server-only";
import { asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { type PlanPlace, holdSession, readPlannedClass, swapPlaces } from "./plan-place";

const toKey = ({ day, gradeKey, slot }: PlanPlace & { gradeKey: string | null }) =>
  `${gradeKey ?? ""} ${day} ${slot}`;

/**
 * A class moved to other hours takes its plans along: each one whose time is gone goes to the first free one from
 * its day on, in the order they were. With no time left in the year it stays, and the week still shows it.
 */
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

  const meetsAt = new Set(times.map(({ day, slot }) => `${day} ${slot}`));
  const taken = new Set(sessions.map((session) => toKey(session)));

  const moving = sessions.filter(
    ({ day, slot, state }) => state === "planned" && !meetsAt.has(`${day} ${slot}`),
  );

  // One transaction has one connection, and each takes the first time the ones before it left.
  for (const { day, gradeKey, id, slot } of moving) {
    const to = times.find((time) => time.day >= day && !taken.has(toKey({ ...time, gradeKey })));

    if (to) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      const other = await holdSession({ classSubjectId, db, gradeKey, place: to });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await swapPlaces({ db, from: { day, slot }, otherId: other.id, sessionId: id, to });
      taken.add(toKey({ ...to, gradeKey }));
    }
  }
}
