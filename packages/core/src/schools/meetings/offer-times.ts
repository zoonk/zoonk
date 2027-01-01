import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName } from "../day/shown-name";
import { startSendingMessages } from "../due/start-due-work";
import { readClassmates } from "../messages/find-recipients";
import { readAsks } from "../messages/message-asks";
import { readLanguageOf } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { cutIntoTimes } from "./meeting-times";

/** A week pressed hour by hour has a stretch or two on each day. */
const MOST_EVENINGS = 15;
const MAX_PLACE = 300;
const MAX_NOTE = 500;
const SHORTEST_MINUTES = 5;
const LONGEST_MINUTES = 120;
const time = z.iso.time({ precision: -1 });

export const MEETING_WAYS = ["inPerson", "phone", "video"] as const;

const ofClass = z.strictObject({ classId: uuidSchema() });
const target = ({ classId }: { classId: string }) => ({ class: classId });

/** One family about one child. */
const toFamily = (childId: string | null, adultId: string | null) => `${childId}:${adultId}`;

/** Who still has a question of this teacher's about when to meet, which shows every time there is. */
async function listAsked({
  childIds,
  db,
  teacherId,
}: {
  childIds: string[];
  db: SchoolsDb;
  teacherId: string;
}): Promise<string[]> {
  const copies = await db.query.messageDeliveries.findMany({
    columns: { personId: true },
    where: {
      answeredAt: { isNull: true },
      message: { aboutId: { in: childIds }, senderId: teacherId },
    },
    with: { message: { columns: { aboutId: true, asks: true } } },
  });

  return copies
    .filter(({ message }) => readAsks(message.asks)?.kind === "meeting")
    .map(({ message, personId }) => toFamily(message.aboutId, personId));
}

/**
 * The times a teacher has for families, said once, and a message to each family it's for. Asking again adds
 * times and never moves one that's taken, and the same times sent twice ask nobody twice.
 */
export const offerMeetings = defineSchoolChange({
  area: "messages",
  input: ofClass.extend({
    evenings: z
      .array(z.strictObject({ day: z.iso.date(), ends: time, starts: time }))
      .min(1)
      .max(MOST_EVENINGS),
    how: z.enum(MEETING_WAYS),
    minutes: z.int().min(SHORTEST_MINUTES).max(LONGEST_MINUTES),
    note: z.string().trim().max(MAX_NOTE).default(""),
    /** Whose families to ask. Null for the whole class. */
    personIds: z.array(uuidSchema()).min(1).nullable(),
    /** The room, or the video's address. */
    place: z.string().trim().max(MAX_PLACE).nullable().default(null),
  }),
  isOnPhone: true,
  name: "offerMeetings",
  output: z.object({ asked: z.int(), times: z.int() }),
  run: async (
    { actor, db, mayUntil, now, school },
    { classId, evenings, minutes, note, personIds, ...how },
  ) => {
    if (how.how === "video" && !(how.place && URL.canParse(how.place))) {
      return refuse("needsLink");
    }

    const teacherId = actor.personId;

    const times = evenings
      .flatMap((evening) => cutIntoTimes({ ...evening, minutes, timeZone: school.timeZone }))
      // Nobody meets a family once they no longer have the class.
      .filter(({ endsAt, startsAt }) => startsAt > now && mayUntil(endsAt)("change", "messages"));

    if (times.length === 0) {
      return refuse("noTimes");
    }

    const own = await db.query.meetingSlots.findMany({ where: { endsAt: { gt: now }, teacherId } });

    // One that would run into another they already offered isn't a second one at the same time.
    const free = times.filter(({ endsAt, startsAt }) =>
      own.every((slot) => endsAt <= slot.startsAt || slot.endsAt <= startsAt),
    );

    const offered =
      free.length > 0
        ? await db
            .insert(tables.meetingSlots)
            .values(free.map((slot) => ({ ...slot, ...how, teacherId })))
            .onConflictDoNothing()
            .returning({ id: tables.meetingSlots.id })
        : [];

    const classmates = await readClassmates({ classId, db, now, school });
    const chosen = personIds ? new Set(personIds) : null;
    const students = classmates.filter(({ personId }) => !chosen || chosen.has(personId));

    const language = await readLanguageOf(db, { personId: teacherId, school });

    const childIds = students.map(({ personId }) => personId);

    // Whoever has a time already isn't asked for another, nor is anybody with the question open and no time new to them.
    const settled = new Set([
      ...own.map(({ childId, takenById }) => toFamily(childId, takenById)),
      ...(offered.length > 0 ? [] : await listAsked({ childIds, db, teacherId })),
    ]);

    for (const { personId } of students) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { recipients: family } = await listFamilies(db, [personId]);
      const recipients = family.filter((one) => !settled.has(toFamily(personId, one.personId)));

      if (recipients.length > 0) {
        // oxlint-disable-next-line no-await-in-loop -- As above.
        await writeMessage({
          db,
          dueAt: now,
          message: {
            aboutId: personId,
            asks: { kind: "meeting", teacherId },
            language,
            senderId: teacherId,
            words: note,
          },
          recipients,
          school,
        });
      }
    }

    return {
      after: { how: how.how, students: students.length, times: offered.length },
      before: null,
      output: { asked: students.length, times: offered.length },
    };
  },
  starts: () => startSendingMessages(),
  target,
  timeout: 20_000,
});

/** A teacher's own times from now on, in every school they're in, and who took each. */
export const listMyMeetings = defineSchoolList({
  area: "messages",
  audiences: ["staff"],
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listMyMeetings",
  output: z.array(
    z.object({
      child: z.string().nullable(),
      childId: z.string().nullable(),
      endsAt: z.iso.datetime(),
      how: z.enum(MEETING_WAYS),
      id: z.string(),
      place: z.string().nullable(),
      schoolId: z.string(),
      startsAt: z.iso.datetime(),
      takenBy: z.string().nullable(),
    }),
  ),
  run: async ({ now, personIds, reach }) => {
    const mine = { in: [...personIds] };

    const slots = await reach.meetingSlots.findMany({
      orderBy: { startsAt: "asc" },
      where: { endsAt: { gt: now }, teacherId: mine },
      with: { child: true },
    });

    // Whoever took one answered this teacher's own message.
    const copies = await reach.messageDeliveries.findMany({
      where: {
        message: { senderId: mine },
        personId: { in: slots.flatMap(({ takenById }) => takenById ?? []) },
      },
      with: { person: true },
    });

    const nameOf = new Map(copies.map(({ person }) => [person.id, getFullName(person)]));

    return slots.map(
      ({ child, childId, endsAt, how, id, place, schoolId, startsAt, takenById }) => ({
        child: child && getFullName(child),
        childId,
        endsAt: endsAt.toISOString(),
        how: z.enum(MEETING_WAYS).parse(how),
        id,
        place,
        schoolId,
        startsAt: startsAt.toISOString(),
        takenBy: nameOf.get(takenById ?? "") ?? null,
      }),
    );
  },
});

/** Takes back a time. A family that had it hears so, and picks another from the same message. */
export const cancelMeeting = defineSchoolChange({
  area: "messages",
  input: z.strictObject({ slotId: uuidSchema() }),
  isOnPhone: true,
  name: "cancelMeeting",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { slotId }) => {
    const slot = foundRow(
      await db.delete(tables.meetingSlots).where(eq(tables.meetingSlots.id, slotId)).returning(),
    );

    if (slot.takenById && slot.childId) {
      const { recipients } = await listFamilies(db, [slot.childId]);

      await writeMessage({
        db,
        dueAt: now,
        message: {
          aboutId: slot.childId,
          asks: { kind: "meeting", teacherId: actor.personId },
          language: await readLanguageOf(db, { personId: actor.personId, school }),
          senderId: actor.personId,
          words: "",
        },
        recipients: recipients.filter(({ personId }) => personId === slot.takenById),
        school,
      });
    }

    return {
      after: { cancelled: true },
      before: { startsAt: slot.startsAt.toISOString() },
      output: {},
    };
  },
  starts: () => startSendingMessages(),
  target: ({ slotId }) => ({ slot: slotId }),
});
