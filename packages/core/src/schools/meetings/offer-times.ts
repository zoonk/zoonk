import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { readClassmates } from "../messages/find-recipients";
import { pickLanguage } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { cutIntoTimes } from "./meeting-times";

const MOST_EVENINGS = 5;
const MAX_PLACE = 300;
const MAX_NOTE = 500;
const time = z.iso.time({ precision: -1 });

export const MEETING_WAYS = ["inPerson", "phone", "video"] as const;

const ofClass = z.strictObject({ classId: uuidSchema() });
const target = ({ classId }: { classId: string }) => ({ class: classId });

/**
 * The times a teacher has for families, said once, and a message to each family it's for. Asking again adds
 * times and never moves one that's taken.
 */
export const offerMeetings = defineSchoolChange({
  area: "messages",
  input: ofClass.extend({
    evenings: z
      .array(z.strictObject({ day: z.iso.date(), ends: time, starts: time }))
      .min(1)
      .max(MOST_EVENINGS),
    how: z.enum(MEETING_WAYS),
    minutes: z.int().min(5).max(120),
    note: z.string().trim().max(MAX_NOTE).default(""),
    /** Whose families to ask. Null for the whole class. */
    personIds: z.array(uuidSchema()).min(1).nullable(),
    /** The room, or the video's address. */
    place: z.string().trim().max(MAX_PLACE).nullable().default(null),
  }),
  name: "offerMeetings",
  output: z.object({ asked: z.int(), times: z.int() }),
  run: async (
    { actor, db, now, school },
    { classId, evenings, minutes, note, personIds, ...how },
  ) => {
    if (how.how === "video" && !(how.place && URL.canParse(how.place))) {
      return refuse("needsLink");
    }

    const teacherId = actor.personId;

    const times = evenings
      .flatMap((evening) => cutIntoTimes({ ...evening, minutes, timeZone: school.timeZone }))
      .filter(({ startsAt }) => startsAt > now);

    if (times.length === 0) {
      return refuse("noTimes");
    }

    const own = await db.meetingSlot.findMany({ where: { endsAt: { gt: now }, teacherId } });

    // One that would run into another they already offered isn't a second one at the same time.
    const free = times.filter(({ endsAt, startsAt }) =>
      own.every((slot) => endsAt <= slot.startsAt || slot.endsAt <= startsAt),
    );

    const { count } = await db.meetingSlot.createMany({
      data: free.map((slot) => ({ ...slot, ...how, teacherId })),
      skipDuplicates: true,
    });

    const classmates = await readClassmates({ classId, db, now, school });
    const chosen = personIds ? new Set(personIds) : null;
    const students = classmates.filter(({ personId }) => !chosen || chosen.has(personId));

    const me = await db.schoolPerson.findUniqueOrThrow({
      include: { contacts: { select: { language: true } } },
      where: { id: teacherId },
    });

    const language = pickLanguage({ contacts: me.contacts, person: me, school });

    for (const { personId } of students) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { recipients } = await listFamilies(db, [personId]);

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
      after: { how: how.how, students: students.length, times: count },
      before: null,
      output: { asked: students.length, times: count },
    };
  },
  target,
  timeout: 20_000,
});

/** A teacher's own times from now on, and who took each. */
export const seeMyMeetings = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeMyMeetings",
  output: z.object({
    times: z.array(
      z.object({
        child: z.string().nullable(),
        childId: z.string().nullable(),
        endsAt: z.iso.datetime(),
        how: z.enum(MEETING_WAYS),
        id: z.string(),
        place: z.string().nullable(),
        startsAt: z.iso.datetime(),
        takenBy: z.string().nullable(),
      }),
    ),
    timeZone: z.string(),
  }),
  run: async ({ actor, db, now, school }) => {
    const slots = await db.meetingSlot.findMany({
      include: { child: true },
      orderBy: { startsAt: "asc" },
      where: { endsAt: { gt: now }, teacherId: actor.personId },
    });

    const adults = await db.schoolPerson.findMany({
      where: { id: { in: slots.flatMap(({ takenById }) => takenById ?? []) } },
    });

    const nameOf = new Map(adults.map((adult) => [adult.id, getFullName(adult)]));

    return {
      times: slots.map(({ child, endsAt, how, id, place, startsAt, takenById }) => ({
        child: child && getFullName(child),
        childId: child?.id ?? null,
        endsAt: endsAt.toISOString(),
        how: z.enum(MEETING_WAYS).parse(how),
        id,
        place,
        startsAt: startsAt.toISOString(),
        takenBy: nameOf.get(takenById ?? "") ?? null,
      })),
      timeZone: school.timeZone,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Takes back a time. A family that had it hears so, and picks another from the same message. */
export const cancelMeeting = defineSchoolChange({
  area: "messages",
  input: z.strictObject({ schoolId: uuidSchema(), slotId: uuidSchema() }),
  name: "cancelMeeting",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { slotId }) => {
    const slot = await db.meetingSlot.findFirst({
      where: { id: slotId, teacherId: actor.personId },
    });

    if (!slot) {
      return refuse("notFound");
    }

    await db.meetingSlot.delete({ where: { id: slotId } });

    if (slot.takenById && slot.childId) {
      const me = await db.schoolPerson.findUniqueOrThrow({
        include: { contacts: { select: { language: true } } },
        where: { id: actor.personId },
      });

      const { recipients } = await listFamilies(db, [slot.childId]);

      await writeMessage({
        db,
        dueAt: now,
        message: {
          aboutId: slot.childId,
          asks: { kind: "meeting", teacherId: actor.personId },
          language: pickLanguage({ contacts: me.contacts, person: me, school }),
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
  target: ({ schoolId }) => ({ school: schoolId }),
});
