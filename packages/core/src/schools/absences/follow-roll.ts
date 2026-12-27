import "server-only";
import { type Absence, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type SeenDay, readSeenDays } from "../attendance/read-seen";
import { finishSchoolWork, hurrySchoolWorks } from "../due/school-due";
import { isForGrownUps } from "../places/grown-ups";
import { askOn, tellArrived } from "./absence-news";
import {
  type AbsenceCase,
  type StoryStep,
  getSaidStart,
  readCase,
  wasCounted,
} from "./absence-story";
import { listStartedExcused } from "./excuse-marks";
import { addToCase, startCase } from "./hold-absence";
import { ALARM_WORK, TELL_WORK, closeEarlierAlarms, stopLooking } from "./settle-absence";
import { isAwaited } from "./when-outdated";
import { type ToldCase, WITH_MESSAGES } from "./who-heard";

/**
 * Long enough to put a wrong tap right before any family hears about it, with what's left of two minutes to
 * get it to them.
 */
export const BEFORE_TELLING_MS = 105_000;

/** A register somebody types in weeks later is a record, and nobody has to look into it. */
const ASKED_ABOUT_DAYS = 7;

type Told = Absence & ToldCase;

type Following = {
  by: string;
  day: Date;
  db: SchoolsDb;
  /** Null for a child whose day has no case. */
  found: { absence: Told; before: AbsenceCase } | null;
  now: Date;
  personId: string;
  school: SchoolFacts;
  seen: SeenDay;
  today: Date;
};

type OpenCase = Following & { found: NonNullable<Following["found"]> };

/** Nobody heard of it and nobody did anything about it, so it never was. */
function isUntold({ absence, before }: OpenCase["found"]): boolean {
  return before.state === "asked" && before.story.length === 1 && absence.messages.length === 0;
}

async function forgetCase(db: SchoolsDb, id: string): Promise<void> {
  await finishSchoolWork(db, { kind: TELL_WORK, rowId: id });

  foundRow(
    await db
      .delete(tables.absences)
      .where(eq(tables.absences.id, id))
      .returning({ id: tables.absences.id }),
  );
}

function oweTelling(db: SchoolsDb, { now, rowId }: { now: Date; rowId: string }): Promise<void> {
  const dueAt = new Date(now.getTime() + BEFORE_TELLING_MS);
  return hurrySchoolWorks(db, { dueAt, kind: TELL_WORK, rowIds: [rowId] });
}

/**
 * "Sick until Friday", and she's back on Wednesday: nobody knows about Thursday anymore, so what was said with
 * Wednesday goes, and her family is asked if she isn't there. A day a class counted already is asked about now.
 */
async function endWhatWasSaid({ day, db, now, personId }: Following): Promise<void> {
  const ahead = await db.query.absences.findMany({
    where: { day: { gt: day }, personId, state: "announced" },
  });

  const after = ahead
    .map(({ id, ...absence }) => ({ id, story: readCase(absence).story }))
    .filter(({ story }) => (getSaidStart(story) ?? "") <= toIsoDay(day));

  const counted = after.filter(({ story }) => wasCounted(story)).map(({ id }) => id);
  const goes = after.map(({ id }) => id).filter((id) => !counted.includes(id));

  await db.delete(tables.absences).where(matching.absences({ id: { in: goes } }));

  for (const rowId of counted) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await oweTelling(db, { now, rowId });
  }
}

/** A class has them in the room, so nobody looks for them, and whoever heard they weren't there hears that they are. */
async function followHere(following: Following): Promise<void> {
  const { by, day, db, found, now, personId, school, today } = following;

  if (day.getTime() === today.getTime()) {
    await closeEarlierAlarms({ by, day, db, now, personId });
  }

  if (!found || found.before.isSeen) {
    return;
  }

  if (isUntold(found)) {
    await forgetCase(db, found.absence.id);
    return;
  }

  await addToCase(db, { absence: found.absence, steps: [{ at: now, personId: by, step: "here" }] });

  await stopLooking(db, found.absence.id);
  await endWhatWasSaid(following);
  await tellArrived({ absence: found.absence, db, now, school });
}

/** A class had them that day and nobody knows where they went, which their case doesn't say yet. */
function isGone({ found, seen: { isAway, lastSeenAt } }: Following): boolean {
  const last = found?.before.story.findLast(({ step }) => step === "away");
  return isAway === "unknown" && lastSeenAt !== null && !last?.lastSeenAt;
}

/** What the class's last word adds to the case, when it isn't what the case says already. */
function toAway(following: Following): StoryStep | null {
  const {
    by,
    found,
    now,
    seen: { lastSeenAt },
  } = following;

  const away = { at: now, personId: by, step: "away" as const };

  if (!found) {
    return lastSeenAt ? { ...away, lastSeenAt } : away;
  }

  const { isExplained, isSeen, state, story } = found.before;

  if (isSeen) {
    return lastSeenAt ? { ...away, lastSeenAt } : { ...away, isCorrection: true };
  }

  // Somebody at school wrote where they are, and no class has seen them since.
  if (state === "closed") {
    return null;
  }

  // An earlier lesson's attendance came later than this one's, or was put right.
  if (isGone(following)) {
    return { ...away, lastSeenAt: lastSeenAt ?? undefined };
  }

  const last = story.findLast(({ step }) => step === "away");
  const isFirst = state === "announced" && !last;

  return isFirst || isExplained || (last?.lastSeenAt && !lastSeenAt) ? away : null;
}

/**
 * Nobody knows why they aren't there. The family is asked, and the school looks for whoever was in a class that
 * same day, since a child who came and is gone is worse than one who didn't come.
 */
async function followAway(following: Following): Promise<boolean> {
  const { day, db, found, now, personId, seen, today } = following;
  const isToday = day.getTime() === today.getTime();
  const away = toAway(following);

  if (!away || (!found && today.getTime() - day.getTime() > ASKED_ABOUT_DAYS * MS_PER_DAY)) {
    return false;
  }

  const isMissing = isToday && away.lastSeenAt !== undefined && seen.isOwnClass;
  const rings = isMissing || Boolean(isToday && away.isCorrection && found?.before.wasAlarm);

  const steps: StoryStep[] = [
    away,
    ...(rings ? [{ at: now, personId: null, step: "alarm" as const }] : []),
  ];

  const id = await saveSteps({ day, db, found, personId, steps });

  if (!id) {
    return false;
  }

  if (rings) {
    await hurrySchoolWorks(db, { dueAt: now, kind: ALARM_WORK, rowIds: [id] });
  }

  if (found && !away.lastSeenAt && !away.isCorrection && found.absence.messages.length > 0) {
    await askOn({ absence: await readTold(db, id), db, now });
  } else if (isToday || found?.before.isSeen) {
    await oweTelling(db, { now, rowId: id });
  }

  return rings;
}

const readTold = (db: SchoolsDb, id: string) =>
  db.query.absences.findFirst({ ...WITH_MESSAGES, where: { id } }).then(foundRow);

/** Null when somebody else began the case meanwhile. */
async function saveSteps({
  day,
  db,
  found,
  personId,
  steps,
}: Pick<Following, "day" | "db" | "found" | "personId"> & { steps: StoryStep[] }): Promise<
  string | null
> {
  if (found) {
    await addToCase(db, { absence: found.absence, steps });
    return found.absence.id;
  }

  const [made] = await db
    .insert(tables.absences)
    .values({ day, personId, ...startCase(steps) })
    .onConflictDoNothing()
    .returning({ id: tables.absences.id });

  return made?.id ?? null;
}

/**
 * Said to be coming later, and a class counted them as away, with a reason or without one. The first begins the wait,
 * and `tellAbsence` finds when it ends.
 */
async function followLater({ by, db, found, now }: OpenCase): Promise<void> {
  const { absence, before } = found;

  if (!wasCounted(before.story)) {
    await addToCase(db, { absence, steps: [{ at: now, personId: by, step: "away" }] });
  }

  await oweTelling(db, { now, rowId: absence.id });
}

/** Away as their family said, with the marks that started as excused for it, to take back if that changes. */
async function followSaid({ by, db, found, now }: OpenCase): Promise<void> {
  const { absence, before } = found;
  const { reason, story } = before;

  // Whoever was in class and left keeps when they were last seen.
  if (story.some(({ lastSeenAt }) => lastSeenAt)) {
    return;
  }

  const excused =
    reason === "sick" ? await listStartedExcused(db, { ...absence, story: before.story }) : [];

  if (!wasCounted(story) || excused.length > 0) {
    const away = { at: now, personId: by, step: "away" as const };
    await addToCase(db, { absence, steps: [{ ...away, ...(excused.length > 0 && { excused }) }] });
  }
}

/** They're away and the school wrote down why. Nobody saw the child, so an alarm stays as it is. */
async function followKnown(following: Following): Promise<void> {
  const { by, db, found, now, seen } = following;

  if (!found) {
    return;
  }

  const { absence, before } = found;
  const explained = { at: now, personId: by, step: "explained" as const };

  if (isUntold(found)) {
    await forgetCase(db, absence.id);
    return;
  }

  if (before.isSeen) {
    // Someone who was here and went home with a reason was never missing.
    if (!seen.lastSeenAt && !seen.isExcepted) {
      const away = { at: now, isCorrection: true, personId: by, step: "away" as const };
      await addToCase(db, { absence, steps: [away, explained] });
      await oweTelling(db, { now, rowId: absence.id });
    }

    return;
  }

  if (seen.isAway && (before.state === "announced" || before.reason === "sick")) {
    await followSaid({ ...following, found });
    return;
  }

  const isOpen = before.state === "asked" || before.state === "toRead";

  if (isOpen && !before.isExplained) {
    await addToCase(db, { absence, steps: [explained] });
  }
}

/** Whether the office has to hear of it now. */
async function followChild(following: Following): Promise<boolean> {
  const { found, seen } = following;

  if (found?.before.isForgotten) {
    return false;
  }

  if (found && seen.isAway && isAwaited(found.before) && !isGone(following)) {
    await followLater({ ...following, found });
    return false;
  }

  if (seen.isAway === "unknown") {
    return followAway(following);
  }

  await (seen.isHere ? followHere(following) : followKnown(following));
  return false;
}

/** The one record each child is kept under now, held in one order so two classes never decide about one at once. */
async function holdChildren(db: SchoolsDb, enrollmentIds: readonly string[]): Promise<string[]> {
  const rows = (
    await db.execute<{ id: string }>(sql`
    SELECT child.id FROM school_people child WHERE child.id IN (
      SELECT COALESCE(person.merged_into_id, person.id) FROM school_people person
        JOIN enrollments enrollment ON enrollment.person_id = person.id
      WHERE enrollment.id = ANY(${sql.param([...enrollmentIds])}::uuid[])
    ) ORDER BY child.id FOR NO KEY UPDATE`)
  ).rows;

  return rows.map(({ id }) => id);
}

/**
 * After every roll: the case of each child it's about says what the day's classes say now. It reads the whole day
 * and not what this roll changed, so putting an early lesson right never settles a later one, and any class that
 * has a child in the room ends the search.
 */
export async function followRoll({
  by,
  day,
  db,
  enrollmentIds,
  now,
  school,
}: Pick<Following, "by" | "day" | "db" | "now" | "school"> & {
  enrollmentIds: readonly string[];
}): Promise<{ isRinging: boolean }> {
  // Nobody looks for a grown-up who didn't come to a lecture. The attendance has it.
  if (isForGrownUps(school.settings.place)) {
    return { isRinging: false };
  }

  const personIds = await holdChildren(db, enrollmentIds);

  await db.execute(sql`
    SELECT id FROM absences WHERE person_id = ANY(${sql.param(personIds)}::uuid[]) AND day = ${day}::date
    ORDER BY id FOR UPDATE`);

  const absences = await db.query.absences.findMany({
    ...WITH_MESSAGES,
    where: { day: { eq: day }, personId: { in: [...personIds] } },
  });

  const caseOf = new Map(absences.map((one) => [one.personId, one]));
  const { timeZone } = school;
  const days = await readSeenDays({ day, db, personIds, timeZone });
  const today = getSchoolDay({ now, timeZone });

  const rang: boolean[] = [];

  for (const [personId, seen] of days) {
    const absence = caseOf.get(personId);
    const found = absence ? { absence, before: readCase(absence) } : null;
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    rang.push(await followChild({ by, day, db, found, now, personId, school, seen, today }));
  }

  return { isRinging: rang.includes(true) };
}
