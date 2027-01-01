import "server-only";
import { eq, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { startCase } from "../absences/hold-absence";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { toInstant } from "../day/school-time";
import { cutIntoTimes } from "../meetings/meeting-times";
import { toJson } from "../work/to-json";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** What the names of a school's people stand for below. */
type Place = {
  adults: { reads: string; who: SeededName }[];
  away: SeededName;
  child: SeededName;
  className: string;
  mother: SeededName;
  school: SeededSchool;
  teacher: SeededName;
};

const TRIP = {
  ar: "نزور متحف العلوم يوم الجمعة. تغادر الحافلة الساعة 8:30. نرجو إرسال الغداء وسترة.",
  en: "We visit the science museum on Friday. The bus leaves at 8:30. Please send lunch and a jacket.",
};

const SIGNED = { answer: { choice: "signed", file: null, voice: null, words: null } };
const MEETING = { ends: "19:00", minutes: 10, starts: "18:00" };
const FIRST_LESSON = "8:40";

/** The attendance of that day, taken now if nobody did. */
async function takeRolls({
  classId,
  day,
  db,
  key,
  takenAt,
  teacher,
}: Pick<Place, "teacher"> & {
  classId: string;
  day: Date;
  db: SchoolsDb;
  key: string;
  takenAt: Date;
}): Promise<string[]> {
  const taken = await db.query.attendanceRolls.findMany({
    columns: { id: true },
    where: { classId, day: { eq: day } },
  });

  if (taken.length > 0) {
    return taken.map(({ id }) => id);
  }

  const enrolled = await db.query.enrollments.findMany({
    columns: { id: true },
    where: { classId },
  });

  const id = seededId(key, "roll", "absence");

  await db
    .insert(tables.attendanceRolls)
    .values({
      classId,
      day,
      expected: enrolled.map((enrollment) => enrollment.id),
      id,
      takenAt,
      takenById: seededPersonId(key, teacher),
    })
    .onConflictDoNothing();

  return [id];
}

/** The class said who's away, which is why anybody asks. */
async function callRoll({
  away,
  ...roll
}: Pick<Place, "away"> & Parameters<typeof takeRolls>[0]): Promise<void> {
  const rollIds = await takeRolls(roll);

  await roll.db
    .insert(tables.attendanceMarks)
    .values(
      rollIds.map((rollId) => ({
        classId: roll.classId,
        code: "unexcused",
        enrollmentId: seededEnrollmentId(roll.key, away),
        meaning: "unexcused" as const,
        rollId,
      })),
    )
    .onConflictDoNothing();
}

/**
 * A week of a class's talk with its families: a trip one signed and another hasn't opened, a question waiting on a
 * mother's page, a talk with her, times to meet, and a child nobody explained today. Written as sent, so nothing
 * leaves for anybody.
 */
export async function seedFamilies({
  adults,
  away,
  child,
  className,
  mother,
  school: { key },
  teacher,
}: Place): Promise<void> {
  const now = new Date();
  const ago = (hours: number) => new Date(now.getTime() - hours * MS_PER_HOUR);
  const personId = (name: SeededName) => seededPersonId(key, name);
  const messageId = (name: string) => seededId(key, "message", name);

  await workInSchool(seededId(key, "school"), async ({ db, school }) => {
    for (const { reads, who } of adults) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.contacts)
        .set({ language: reads })
        .where(eq(tables.contacts.personId, personId(who)));
    }

    const today = getIsoDay({ now, timeZone: school.timeZone });
    const firstLesson = toInstant({ day: today, time: FIRST_LESSON, timeZone: school.timeZone });
    const missedAt = firstLesson < now ? firstLesson : ago(1);
    const absenceId = seededId(key, "absence", ...away);

    await db
      .insert(tables.absences)
      .values({
        day: parseIsoDay(today),
        id: absenceId,
        personId: personId(away),
        ...startCase([{ at: missedAt, personId: personId(teacher), step: "away" }]),
      })
      .onConflictDoNothing();

    const byTeacher = { language: "en", senderId: personId(teacher) };

    const messages: (typeof tables.schoolMessages.$inferInsert)[] = [
      {
        ...byTeacher,
        asks: toJson({ kind: "signature" }),
        audience: { className, count: 2, isAll: false, withoutAdult: [] },
        createdAt: ago(50),
        id: messageId("trip"),
        translations: toJson({ ar: { options: [], words: TRIP.ar } }),
        words: TRIP.en,
      },
      {
        aboutId: personId(child),
        createdAt: ago(26),
        fromFamily: true,
        id: messageId("question"),
        language: "en",
        senderId: personId(mother),
        words: `Hi! ${child[0]} forgot the science book at school. Is the homework online too?`,
      },
      {
        ...byTeacher,
        aboutId: personId(child),
        createdAt: ago(25),
        id: messageId("reply"),
        threadId: messageId("question"),
        words: "It is, all of it. The book will be on the front desk tomorrow.",
      },
      {
        ...byTeacher,
        aboutId: personId(child),
        asks: toJson({ kind: "yesNo" }),
        createdAt: ago(3),
        id: messageId("poster"),
        words: `Can ${child[0]} stay until 4:30 on Thursday to finish the science poster?`,
      },
      {
        ...byTeacher,
        aboutId: personId(child),
        asks: toJson({ kind: "meeting", teacherId: personId(teacher) }),
        createdAt: ago(2),
        id: messageId("meeting"),
        words: "",
      },
      {
        aboutId: personId(away),
        absenceId,
        asks: toJson({ kind: "absence", news: null }),
        createdAt: missedAt,
        id: messageId("absence"),
        isUrgent: true,
        language: "en",
        words: "",
      },
    ];

    await db.insert(tables.schoolMessages).values(messages).onConflictDoNothing();

    const grandparent = adults.find(({ who }) => who !== mother)?.who ?? mother;

    const copies = [
      { child, message: "trip", person: mother, ...SIGNED, answeredAt: ago(48), openedAt: ago(48) },
      { child: away, message: "trip", person: grandparent },
      { child, message: "question", openedAt: ago(25), person: teacher },
      { child, message: "reply", openedAt: ago(24), person: mother },
      { child, message: "poster", person: mother },
      { child, message: "meeting", person: mother },
      { child: away, message: "absence", person: grandparent },
    ];

    await db
      .insert(tables.messageDeliveries)
      .values(
        copies.map(({ child: about, message, person, ...copy }) => ({
          ...copy,
          childIds: [personId(about)],
          createdAt: messages.find(({ id }) => id === messageId(message))?.createdAt,
          id: seededId(key, "delivery", message, ...person),
          messageId: messageId(message),
          personId: personId(person),
          state: "sent" as const,
          talkId: seededId(key, "talk", message === "reply" ? "question" : message, ...about),
        })),
      )
      .onConflictDoNothing();

    const day = addIsoDays({ day: today, days: 3 });

    await db
      .insert(tables.meetingSlots)
      .values(
        cutIntoTimes({ ...MEETING, day, timeZone: school.timeZone }).map((slot, index) => ({
          ...slot,
          how: "inPerson",
          id: seededId(key, "slot", String(index)),
          place: "Room 4",
          teacherId: personId(teacher),
        })),
      )
      .onConflictDoNothing();

    await callRoll({
      away,
      classId: seededClassId(key, className),
      day: parseIsoDay(today),
      db,
      key,
      takenAt: missedAt,
      teacher,
    });
  });
}
