import "server-only";
import { type Absence } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { findCode, toMeaning } from "../attendance/attendance-codes";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { type AbsenceAnswer } from "../messages/message-asks";
import { getSchoolLanguage } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { listPersonIds } from "../people/person-ids";
import { yearRulesSchema } from "../places/year-schema";
import { toJson } from "../work/to-json";
import { type StoryStep, readStory } from "./absence-story";

export const ALARM_WORK = "raiseAlarm";
export const WORDS_WORK = "tellWords";

export async function holdAbsence(db: SchoolsDb, id: string): Promise<Absence | null> {
  await db.$queryRaw`SELECT id FROM absences WHERE id = ${id}::uuid FOR UPDATE`;
  return db.absence.findUnique({ where: { id } });
}

export function addToStory(absence: Pick<Absence, "story">, step: StoryStep) {
  return toJson([...readStory(absence.story), step]);
}

/** Once a family says why, the class's attendance says so too: away, with a reason. */
async function explainMarks({
  absence: { endsOn, personId, startsOn },
  db,
}: {
  absence: Absence;
  db: SchoolsDb;
}): Promise<void> {
  const marks = await db.attendanceMark.findMany({
    include: {
      roll: { include: { schoolClass: { include: { year: { select: { rules: true } } } } } },
    },
    where: {
      enrollment: { personId: { in: await listPersonIds(db, personId) } },
      meaning: "unexcused",
      roll: { day: { gte: startsOn, lte: endsOn } },
    },
  });

  for (const { id, roll } of marks) {
    const code = findCode(yearRulesSchema.parse(roll.schoolClass.year.rules), "excused");

    if (code) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.attendanceMark.update({
        data: { code: code.key, meaning: toMeaning(code) },
        where: { id },
      });

      // A phone that still has the roll open learns that it's behind.
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await db.attendanceRoll.update({
        data: { revision: { increment: 1 } },
        where: { id: roll.id },
      });
    }
  }
}

/**
 * What a family's answer does to the story of an absence. "I didn't know" is an alarm, and no other answer ends
 * one: whoever holds a phone could tap it, so a person at school writes where the child is.
 */
export async function answerAbsence({
  absenceId,
  adultId,
  choice,
  db,
  now,
  words,
}: {
  absenceId: string;
  adultId: string;
  /** Null when they only wrote or spoke, which a person has to read. */
  choice: AbsenceAnswer | null;
  db: SchoolsDb;
  now: Date;
  /** Sealed. */
  words: string | null;
}): Promise<Absence["state"]> {
  const absence = await holdAbsence(db, absenceId);

  if (!absence || absence.state === "closed") {
    return "closed";
  }

  const answered = addToStory(absence, {
    at: now,
    choice,
    personId: adultId,
    step: "answered",
    words,
  });

  const where = { id: absenceId };

  if (choice === null || absence.state === "alarm") {
    await db.absence.update({ data: { story: answered, ...(words && { words }) }, where });

    // Once, whoever writes after: an alarm is telling them already.
    if (
      absence.state !== "alarm" &&
      !readStory(absence.story).some(({ step }) => step === "told")
    ) {
      await oweSchoolWork(db, { dueAt: now, kind: WORDS_WORK, rowId: absenceId });
    }

    return absence.state;
  }

  if (choice === "unknown") {
    const story = addToStory({ story: answered }, { at: now, personId: adultId, step: "alarm" });
    const { personId } = absence;

    const open = await db.absence.count({
      where: { id: { not: absenceId }, personId, state: "alarm" },
    });

    // One alarm for one child: the earlier day's is still open, and it's about the same child.
    if (open === 0) {
      await db.absence.update({
        data: { alarmedAt: now, reason: null, state: "alarm", story },
        where,
      });

      await oweSchoolWork(db, { dueAt: now, kind: ALARM_WORK, rowId: absenceId });
    }

    return "alarm";
  }

  await db.absence.update({
    data: { reason: choice, state: "explained", story: answered, ...(words && { words }) },
    where,
  });

  // Someone who's coming later is still expected, so the class sees them as away until they're in.
  if (choice === "sick") {
    await explainMarks({ absence, db });
  }

  return "explained";
}

/** Whoever was told the child isn't there hears that they are. */
async function tellArrived({
  absence: { id, personId },
  db,
  now,
  school,
}: {
  absence: Absence;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<void> {
  const told = await db.messageDelivery.findMany({
    select: { messageId: true, personId: true, talkId: true },
    where: { message: { absenceId: id }, state: { in: ["sending", "sent"] } },
  });

  const threadId = told[0]?.messageId;

  if (!threadId) {
    return;
  }

  const talkOf = new Map(told.map((one) => [one.personId, one.talkId]));
  const { recipients } = await listFamilies(db, [personId]);

  await writeMessage({
    db,
    dueAt: now,
    message: {
      aboutId: personId,
      asks: { kind: "arrived" },
      isUrgent: true,
      language: getSchoolLanguage(school),
      senderId: null,
      threadId,
      words: "",
    },
    recipients: recipients.flatMap((one) => {
      const talkId = talkOf.get(one.personId);
      return talkId ? [{ ...one, talkId }] : [];
    }),
    school,
  });
}

/** Ends the story: the class saw the child, or somebody wrote where they are. */
export async function closeAbsence({
  absence,
  by,
  db,
  now,
  school,
  step,
  words = null,
}: {
  absence: Absence;
  by: string | null;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  step: "found" | "here";
  /** Sealed. */
  words?: string | null;
}): Promise<void> {
  await db.absence.update({
    data: {
      closedAt: now,
      state: "closed",
      story: addToStory(absence, { at: now, personId: by, step, words }),
    },
    where: { id: absence.id },
  });

  await finishSchoolWork(db, { kind: ALARM_WORK, rowId: absence.id });

  if (step === "here") {
    await tellArrived({ absence, db, now, school });
  }
}
