import "server-only";
import { type Filter, type MeetingSlot, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  defineSchoolChange,
  defineSchoolList,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName } from "../day/shown-name";
import { mustBeTheirs } from "../messages/may-answer";
import { readAsks } from "../messages/message-asks";
import { toJson } from "../work/to-json";
import { pickInARow } from "./meeting-times";
import { MEETING_WAYS } from "./offer-times";

const onDelivery = z.strictObject({ deliveryId: uuidSchema() });
const target = ({ deliveryId }: { deliveryId: string }) => ({ delivery: deliveryId });

/** How and where a talk is, which a family knows before it picks an hour. */
const wayShape = {
  how: z.enum(MEETING_WAYS).meta({ id: "MeetingWay" }),
  place: z.string().nullable(),
};

const timeSchema = z.object({ id: z.string(), startsAt: z.iso.datetime(), ...wayShape });

/** The room of a talk anybody may still take. A video's address is only for whoever has the talk. */
function showWay({ how, place }: Pick<MeetingSlot, "how" | "place">) {
  const way = z.enum(MEETING_WAYS).parse(how);
  return { how: way, place: way === "inPerson" ? place : null };
}

/** Every message in which this teacher asked to talk about this child. */
const asksToMeet = ({ childId, teacherId }: { childId: string; teacherId: string }) =>
  ({
    RAW: (row) => jsonAt(row.asks, ["teacherId"]).eq(teacherId),
    aboutId: childId,
  }) satisfies Filter<"schoolMessages">;

/** The meeting a message asks for: with whom, about which child, and whose copy it is. */
async function readAsked(db: SchoolsDb, deliveryId: string) {
  const { childIds, message, personId } = foundRow(
    await db.query.messageDeliveries.findFirst({
      where: { id: deliveryId },
      with: { message: { with: { about: true } } },
    }),
  );

  const asks = readAsks(message.asks);

  return asks?.kind === "meeting" && message.about
    ? { adultId: personId, child: message.about, childIds, teacherId: asks.teacherId }
    : null;
}

/**
 * The times still free for the meeting one message asks for, and the one this adult has. Where and when the child's
 * other parent meets the teacher is nobody else's: after a hard separation, knowing it is dangerous.
 */
export const seeMeetingTimes = defineSchoolRead({
  area: "messages",
  audiences: ["family"],
  input: onDelivery,
  isOnPhone: true,
  name: "seeMeetingTimes",
  output: z.object({
    child: z.string(),
    taken: timeSchema.nullable(),
    teacher: z.string(),
    timeZone: z.string(),
    times: z.array(timeSchema),
  }),
  run: async ({ actor, db, now, school }, { deliveryId }) => {
    const asked = await readAsked(db, deliveryId);

    const slots = asked
      ? await db.query.meetingSlots.findMany({
          orderBy: { startsAt: "asc" },
          where: { endsAt: { gt: now }, teacherId: asked.teacherId },
        })
      : [];

    const teacher = asked
      ? await db.query.schoolPeople.findFirst({ where: { id: asked.teacherId } })
      : null;

    const taken = slots.find(
      ({ childId, takenById }) => childId === asked?.child.id && takenById === actor.personId,
    );

    return {
      child: asked ? (asked.child.calledName ?? asked.child.givenName) : "",
      taken: taken
        ? {
            how: z.enum(MEETING_WAYS).parse(taken.how),
            id: taken.id,
            place: taken.place,
            startsAt: taken.startsAt.toISOString(),
          }
        : null,
      teacher: teacher ? getFullName(teacher) : "",
      timeZone: school.timeZone,
      times: slots
        .filter(({ startsAt, takenById }) => takenById === null && startsAt > now)
        .map((slot) => ({ ...showWay(slot), id: slot.id, startsAt: slot.startsAt.toISOString() })),
    };
  },
  target,
});

/** Takes a time for the meeting a message asks for, and gives back the one they had. */
async function take({
  adultId,
  db,
  deliveryId,
  now,
  school,
  slotId,
}: {
  adultId: string;
  db: SchoolsDb;
  deliveryId: string;
  now: Date;
  school: SchoolFacts;
  slotId: string | null;
}): Promise<{ had: string | null; startsAt: string | null }> {
  const asked = (await readAsked(db, deliveryId)) ?? refuse("notFound");
  const { child, childIds, teacherId } = asked;

  // Each child's own, since several may be booked behind one door. What they have can always be given back.
  if (slotId) {
    await mustBeTheirs({ adultId, childIds, db, now, school });
  }

  const had = await db.query.meetingSlots.findFirst({
    where: { childId: child.id, endsAt: { gt: now }, takenById: adultId, teacherId },
  });

  if (slotId && slotId !== had?.id) {
    const { rowCount } = await db
      .update(tables.meetingSlots)
      .set({ childId: child.id, takenById: adultId })
      .where(
        matching.meetingSlots({
          id: slotId,
          startsAt: { gt: now },
          takenById: { isNull: true },
          teacherId,
        }),
      );

    if (!rowCount) {
      return refuse("taken");
    }
  }

  if (had && had.id !== slotId) {
    foundRow(
      await db
        .update(tables.meetingSlots)
        .set({ childId: null, takenById: null })
        .where(eq(tables.meetingSlots.id, had.id))
        .returning({ id: tables.meetingSlots.id }),
    );
  }

  const booked = slotId ? await db.query.meetingSlots.findFirst({ where: { id: slotId } }) : null;
  const startsAt = booked?.startsAt.toISOString() ?? null;

  foundRow(
    await db
      .update(tables.messageDeliveries)
      .set(booked ? { openedAt: now } : { answer: null, answeredAt: null })
      .where(eq(tables.messageDeliveries.id, deliveryId))
      .returning({ id: tables.messageDeliveries.id }),
  );

  if (booked) {
    // Asked more than once for the same meeting, they answered every time.
    await db
      .update(tables.messageDeliveries)
      .set({ answer: toJson({ choice: startsAt, words: null }), answeredAt: now })
      .where(
        matching.messageDeliveries({
          message: asksToMeet({ childId: child.id, teacherId }),
          personId: adultId,
        }),
      );
  }

  return { had: had?.startsAt.toISOString() ?? null, startsAt };
}

/**
 * Books a time, moves to another one, or gives it back with null. The row itself is claimed, so of two
 * families that press at once one gets it and the other hears that it's gone.
 */
export const bookMeeting = defineSchoolChange({
  area: "messages",
  audiences: ["family"],
  input: onDelivery.extend({ slotId: uuidSchema().nullable() }),
  isOnPhone: true,
  name: "bookMeeting",
  output: z.object({ startsAt: z.iso.datetime().nullable() }),
  run: async ({ actor, db, now, school }, { deliveryId, slotId }) => {
    const adultId = actor.personId;
    const { had, startsAt } = await take({ adultId, db, deliveryId, now, school, slotId });
    return { after: { startsAt }, before: { startsAt: had }, output: { startsAt } };
  },
  target,
});

const MOST_TOGETHER = 12;

const suggestedSchema = z.object({
  child: z.string(),
  deliveryId: z.string(),
  schoolId: z.string(),
  slotId: z.string(),
  startsAt: z.iso.datetime(),
  teacher: z.string(),
  timeZone: z.string(),
  ...wayShape,
});

/**
 * For a family that several teachers want to talk with: one time for each, on one trip. Empty when there's one
 * meeting or none to book, or no evening fits them all.
 */
export const listMeetingsTogether = defineSchoolList({
  area: "messages",
  audiences: ["family"],
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listMeetingsTogether",
  output: z.array(suggestedSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const rows = await reach.messageDeliveries.findMany({
      orderBy: { createdAt: "desc" },
      where: {
        answeredAt: { isNull: true },
        message: { fromFamily: false },
        personId: { in: [...personIds] },
      },
      with: { message: { with: { about: true, sender: true } } },
    });

    const asked = rows.flatMap(({ id, message, schoolId }) => {
      const asks = readAsks(message.asks);

      return asks?.kind === "meeting" && message.about && message.sender
        ? [
            {
              child: message.about.calledName ?? message.about.givenName,
              id,
              key: `${message.about.id}:${asks.teacherId}`,
              schoolId,
              teacher: getFullName(message.sender),
              teacherId: asks.teacherId,
            },
          ]
        : [];
    });

    // A teacher who asked twice about one child wants one meeting.
    const once = [...new Map(asked.map((one) => [one.key, one])).values()];

    const slots = await reach.meetingSlots.findMany({
      orderBy: { startsAt: "asc" },
      where: {
        startsAt: { gt: now },
        takenById: { isNull: true },
        teacherId: { in: once.map(({ teacherId }) => teacherId) },
      },
    });

    return schools.flatMap((school) => {
      const here = once.filter(({ schoolId }) => schoolId === school.id);

      const picks =
        here.length > 1 && here.length <= MOST_TOGETHER
          ? pickInARow({
              asks: here.map(({ id, teacherId }) => ({
                id,
                times: slots.filter((slot) => slot.teacherId === teacherId),
              })),
              timeZone: school.timeZone,
            })
          : null;

      return here.flatMap(({ child, id, schoolId, teacher }) => {
        const time = picks?.get(id);
        const slot = slots.find((one) => one.id === time?.id);

        return slot
          ? [
              {
                child,
                deliveryId: id,
                schoolId,
                slotId: slot.id,
                startsAt: slot.startsAt.toISOString(),
                teacher,
                timeZone: school.timeZone,
                ...showWay(slot),
              },
            ]
          : [];
      });
    });
  },
});

/** Books all of them with one tap, or none when somebody just took one. */
export const bookTogether = defineSchoolChange({
  area: "messages",
  audiences: ["family"],
  input: onDelivery.extend({
    others: z
      .array(z.strictObject({ deliveryId: uuidSchema(), slotId: uuidSchema() }))
      .max(MOST_TOGETHER),
    slotId: uuidSchema(),
  }),
  isOnPhone: true,
  name: "bookTogether",
  output: z.object({ booked: z.int() }),
  run: async ({ actor, db, now, school }, { deliveryId, others, slotId }) => {
    const theirs = await db.$count(
      tables.messageDeliveries,
      matching.messageDeliveries({
        id: { in: others.map((one) => one.deliveryId) },
        personId: actor.personId,
      }),
    );

    if (theirs !== others.length) {
      return refuse("notFound");
    }

    const all = [{ deliveryId, slotId }, ...others];

    for (const one of all) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await take({ ...one, adultId: actor.personId, db, now, school });
    }

    return { after: { booked: all.length }, before: null, output: { booked: all.length } };
  },
  target,
});
