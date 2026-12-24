import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";

/** Long enough to put a wrong tap right before any family hears about it. */
const BEFORE_TELLING_MS = 120_000;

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

/**
 * Someone marked away by mistake, or who came in later. Nobody hears about an absence that hasn't been
 * told yet, and one that has is closed. It stays while another roll of the day still says they're away.
 */
export async function endAbsences({
  day,
  db,
  now,
  personIds,
}: {
  day: Date;
  db: SchoolsDb;
  now: Date;
  personIds: string[];
}): Promise<void> {
  if (personIds.length === 0) {
    return;
  }

  const stillAway = await db.attendanceMark.findMany({
    select: { enrollment: { select: { personId: true } } },
    where: { enrollment: { personId: { in: personIds } }, meaning: "unexcused", roll: { day } },
  });

  const away = new Set(stillAway.map(({ enrollment }) => enrollment.personId));

  const absences = await db.absence.findMany({
    include: { message: { select: { id: true } } },
    where: {
      endsOn: day,
      personId: { in: personIds.filter((id) => !away.has(id)) },
      startsOn: day,
      state: "asked",
    },
  });

  for (const { id } of absences) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await finishSchoolWork(db, { kind: "tellAbsence", rowId: id });
  }

  const told = absences.filter(({ message }) => message);
  const untold = absences.filter(({ message }) => !message);

  await db.absence.deleteMany({ where: { id: { in: untold.map(({ id }) => id) } } });

  await db.absence.updateMany({
    data: { closedAt: now, state: "closed" },
    where: { id: { in: told.map(({ id }) => id) } },
  });
}
