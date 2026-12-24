import "server-only";
import { type Absence } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { type AbsenceAnswer } from "../messages/message-asks";
import { listWholePerson } from "../people/person-ids";
import { type AbsenceCase, type StoryStep, readCase } from "./absence-story";
import { excuseMarks, holdDayRolls, unexcuseMarks } from "./excuse-marks";
import { addToCase, holdAbsence, withSteps } from "./hold-absence";

export const ALARM_WORK = "raiseAlarm";
export const WORDS_WORK = "tellWords";
export const TELL_WORK = "tellAbsence";

/** One email for all a family writes about one absence, until somebody at school closes it. */
async function oweWords(db: SchoolsDb, { id, story }: Pick<AbsenceCase, "story"> & { id: string }) {
  const closed = story.findLastIndex(({ step }) => step === "found" || step === "here");

  if (!story.slice(closed + 1).some(({ step }) => step === "told")) {
    await oweSchoolWork(db, { dueAt: new Date(), kind: WORDS_WORK, rowId: id });
  }
}

/** An illness excuses the day while nobody says anything worse. */
async function followExcuse({
  absence,
  answered,
  db,
}: {
  absence: Absence;
  answered: StoryStep;
  db: SchoolsDb;
}): Promise<StoryStep> {
  const before = readCase(absence);

  // Whoever closed it knew where the child was, so what's said after is only read.
  if (before.isClosed) {
    return answered;
  }

  const after = readCase({ ...absence, ...withSteps(absence, [answered]) });

  if (after.reason !== "sick") {
    await unexcuseMarks(db, before.story);
    return answered;
  }

  const excused = await excuseMarks(db, absence);
  return excused ? { ...answered, excused } : { ...answered, isUnread: true };
}

type Answered = {
  absenceId: string;
  adultId: string;
  /** Null when they only wrote or spoke, which a person has to read. */
  choice: AbsenceAnswer | null;
  db: SchoolsDb;
  deliveryId: string;
  file: string | null;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  voice: string | null;
  /** Sealed. */
  words: string | null;
};

/**
 * What a family's answer does to an absence. "I didn't know" is an alarm on the day itself, and no other answer
 * ends one: whoever holds a phone could tap it, so a person at school writes where the child is.
 */
export async function answerAbsence({
  absenceId,
  adultId,
  choice,
  db,
  deliveryId,
  file,
  now,
  school,
  voice,
  words,
}: Answered): Promise<Absence["state"]> {
  const found = await db.absence.findUniqueOrThrow({ where: { id: absenceId } });
  await holdDayRolls(db, found);
  const absence = (await holdAbsence(db, absenceId)) ?? found;
  const before = readCase(absence);

  if (before.isForgotten) {
    return before.state;
  }

  const answered = await followExcuse({
    absence,
    answered: {
      at: now,
      choice,
      deliveryId,
      file,
      isUnread: choice === null,
      personId: adultId,
      step: "answered",
      voice,
      words,
    },
    db,
  });

  const isToday =
    absence.day.getTime() === getSchoolDay({ now, timeZone: school.timeZone }).getTime();

  const raises = choice === "unknown" && isToday && !before.isClosed && before.state !== "alarm";

  const after = await addToCase(db, {
    absence,
    steps: [answered, ...(raises ? [{ at: now, personId: adultId, step: "alarm" as const }] : [])],
  });

  if (raises) {
    await oweSchoolWork(db, { dueAt: now, kind: ALARM_WORK, rowId: absenceId });
  } else if (after.state === "toRead") {
    await oweWords(db, { id: absenceId, story: after.story });
  }

  return after.state;
}

/** Whether words that arrived by phone may be about an absence: these are the ones somebody still looks into. */
const OPEN: Absence["state"][] = ["alarm", "asked", "explained", "toRead"];

/**
 * Words an adult wrote on a day the child has an open case, when nothing says what they answer. The office reads
 * them at once beside the case. They settle nothing, take nothing back, and the others go on being asked. False
 * when there's no such case, so they're only wherever else they went.
 */
export async function noteFamilyWords({
  adultId,
  childId,
  db,
  now,
  school,
  words,
}: {
  adultId: string;
  /** Any record of the child's. */
  childId: string;
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  /** Sealed. */
  words: string;
}): Promise<boolean> {
  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const personId = { in: await listWholePerson(db, childId) };
  const open = await db.absence.findFirst({ where: { day, personId, state: { in: OPEN } } });
  const absence = open && (await holdAbsence(db, open.id));

  if (!absence || !OPEN.includes(absence.state) || readCase(absence).isForgotten) {
    return false;
  }

  const step = { at: now, isUnsure: true, personId: adultId, step: "answered" as const, words };
  const { state, story } = await addToCase(db, { absence, steps: [step] });

  if (state !== "alarm") {
    await oweWords(db, { id: absence.id, story });
  }

  return true;
}

/** Nobody has to be told anymore, or looked for. */
export async function stopLooking(db: SchoolsDb, absenceId: string): Promise<void> {
  await finishSchoolWork(db, { kind: ALARM_WORK, rowId: absenceId });
  await finishSchoolWork(db, { kind: TELL_WORK, rowId: absenceId });
}

/** A child who was found, or whom a class sees, isn't missing since an earlier day either. */
export async function closeEarlierAlarms({
  by,
  day,
  db,
  now,
  personId,
}: {
  by: string | null;
  day: Date;
  db: SchoolsDb;
  now: Date;
  personId: string;
}): Promise<void> {
  const earlier = await db.absence.findMany({
    orderBy: { id: "asc" },
    where: { day: { lt: day }, personId, state: "alarm" },
  });

  for (const { id } of earlier) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const absence = await holdAbsence(db, id);

    if (absence?.state === "alarm") {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await addToCase(db, { absence, steps: [{ at: now, personId: by, step: "found" }] });
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await stopLooking(db, id);
    }
  }
}
