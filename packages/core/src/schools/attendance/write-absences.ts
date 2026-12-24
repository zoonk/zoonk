import "server-only";
import { type AbsenceWhereInput } from "@zoonk/db";
import { closeAbsence } from "../absences/settle-absence";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";

/**
 * Long enough to put a wrong tap right before any family hears about it, with what's left of two minutes to
 * get it to them.
 */
export const BEFORE_TELLING_MS = 105_000;

/**
 * Starts the story of each absence nobody explained, and owes the message about it when it's today's. An
 * older day's is there for the office to ask about, since "didn't arrive" the day after helps nobody.
 */
export async function writeAbsences({
  day,
  db,
  isToday,
  now,
  personIds,
}: {
  day: Date;
  db: SchoolsDb;
  isToday: boolean;
  now: Date;
  personIds: string[];
}): Promise<void> {
  if (personIds.length === 0) {
    return;
  }

  const known = await db.absence.findMany({
    select: { personId: true },
    where: { endsOn: { gte: day }, personId: { in: personIds }, startsOn: { lte: day } },
  });

  const explained = new Set(known.map(({ personId }) => personId));
  const unexplained = personIds.filter((personId) => !explained.has(personId));

  if (unexplained.length === 0) {
    return;
  }

  const absences = await db.absence.createManyAndReturn({
    data: unexplained.map((personId) => ({
      endsOn: day,
      personId,
      startsOn: day,
      state: "asked" as const,
    })),
    select: { id: true },
    skipDuplicates: true,
  });

  if (isToday) {
    const dueAt = new Date(now.getTime() + BEFORE_TELLING_MS);

    for (const { id } of absences) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await oweSchoolWork(db, { dueAt, kind: "tellAbsence", rowId: id });
    }
  }
}

/** Absences the class seeing the child ends. One that's explained by an illness stays as it was told. */
const ENDS_WHEN_SEEN = {
  OR: [{ state: { in: ["alarm", "asked"] } }, { reason: "later", state: "explained" }],
} satisfies AbsenceWhereInput;

/**
 * Someone marked away by mistake, or who came in later. Nobody hears about an absence that hasn't been
 * told yet, and whoever heard of one hears that the child is there. It stays while another roll of the day
 * still says they're away.
 */
export async function endAbsences({
  by,
  day,
  db,
  now,
  personIds,
  school,
}: {
  by: string;
  day: Date;
  db: SchoolsDb;
  now: Date;
  personIds: string[];
  school: SchoolFacts;
}): Promise<void> {
  if (personIds.length === 0) {
    return;
  }

  const stillAway = await db.attendanceMark.findMany({
    select: { enrollment: { select: { personId: true } } },
    where: { enrollment: { personId: { in: personIds } }, meaning: "unexcused", roll: { day } },
  });

  const away = new Set(stillAway.map(({ enrollment }) => enrollment.personId));
  const seen = personIds.filter((id) => !away.has(id));

  // Held first, so a message on its way out either sees it's over or is known to have gone.
  await db.$queryRaw`
    SELECT id FROM absences WHERE person_id = ANY (${seen}::uuid[]) AND starts_on = ${day}::date
    ORDER BY id FOR UPDATE`;

  const absences = await db.absence.findMany({
    include: { message: { select: { id: true } } },
    where: { ...ENDS_WHEN_SEEN, endsOn: day, personId: { in: seen }, startsOn: day },
  });

  for (const { message, ...absence } of absences) {
    if (message || absence.state !== "asked") {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await closeAbsence({ absence, by, db, now, school, step: "here" });
    } else {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await finishSchoolWork(db, { kind: "tellAbsence", rowId: absence.id });
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await db.absence.delete({ where: { id: absence.id } });
    }
  }
}
