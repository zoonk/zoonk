import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { seal, unseal } from "../access/seal";
import { toDate, toDay } from "../day/day-date";
import { getFullName, getInitials } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { readAnswer } from "../messages/message-asks";
import { listPersonIds } from "../people/person-ids";
import { findPlace } from "../places/find-place";
import { readStory } from "./absence-story";
import { NEXT_PERSON_MS } from "./plan-alarm";
import { addToStory, closeAbsence, holdAbsence } from "./settle-absence";

const MAX_WORDS = 1000;
const inSchool = z.strictObject({ schoolId: uuidSchema() });
const PHONES = new Set(["call", "text", "whatsapp"]);

const waitingSchema = z.object({
  absenceId: z.string(),
  /** When the family said they didn't know. */
  alarmedAt: z.iso.datetime().nullable(),
  /** Whoever said they're calling. */
  calling: z.string().nullable(),
  className: z.string().nullable(),
  /** What somebody of the family wrote or said, without a tap that says which it is. */
  heard: z.array(
    z.object({ deliveryId: z.string(), hasVoice: z.boolean(), words: z.string().nullable() }),
  ),
  initials: z.string(),
  name: z.string(),
  personId: z.string(),
  /** Whom to call, in the order the school wrote them. */
  phones: z.array(
    z.object({ name: z.string(), number: z.string(), relation: z.string(), shown: z.string() }),
  ),
  /**
   * How far the message got: `alarm`, nobody to tell, on its way, sent, opened, or that the family said they're
   * coming later and they aren't here yet.
   */
  state: z.enum(["alarm", "later", "nobody", "opened", "sent", "unreached", "waiting"]),
});
export type WaitingAbsence = z.output<typeof waitingSchema>;

type State = WaitingAbsence["state"];

/** A child nobody can place, then whoever must be called, then those whose family may still answer. */
const ORDER: State[] = ["alarm", "nobody", "unreached", "opened", "sent", "waiting", "later"];

function readState({
  absence,
  copies,
}: {
  absence: { state: string };
  copies: readonly { openedAt: Date | null; state: string }[] | null;
}): State {
  if (absence.state === "alarm") {
    return "alarm";
  }

  if (absence.state === "explained") {
    return "later";
  }

  if (copies === null) {
    return "waiting";
  }

  if (copies.length === 0) {
    return "nobody";
  }

  if (copies.some(({ openedAt }) => openedAt)) {
    return "opened";
  }

  if (copies.some(({ state }) => state === "sent" || state === "sending")) {
    return "sent";
  }

  return copies.every(({ state }) => state === "unreached" || state === "stopped")
    ? "unreached"
    : "waiting";
}

/** The children nobody has heard about today, and any alarm still open from before. */
export const seeAbsences = defineSchoolRead({
  area: "attendance",
  input: inSchool,
  name: "seeAbsences",
  output: z.object({
    absences: z.array(waitingSchema),
    /** Whom the country says to call when a child can't be found. */
    help: z.array(z.object({ name: z.string(), phone: z.string() })),
    timeZone: z.string(),
  }),
  run: async ({ db, may, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const absences = await db.absence.findMany({
      include: {
        message: { include: { deliveries: { orderBy: { createdAt: "asc" } } } },
        person: {
          include: {
            enrollments: {
              include: { schoolClass: { select: { name: true } } },
              where: { endsOn: null, kind: "main" },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      where: {
        OR: [
          { state: "alarm" },
          { startsOn: today, state: "asked" },
          { reason: "later", startsOn: today, state: "explained" },
        ],
      },
    });

    const guardians = may("see", "contacts")
      ? await db.guardian.findMany({
          include: { adult: { include: { contacts: { orderBy: { createdAt: "asc" } } } } },
          orderBy: { createdAt: "asc" },
          where: {
            child: {
              OR: [
                { id: { in: absences.map(({ personId }) => personId) } },
                { mergedIntoId: { in: absences.map(({ personId }) => personId) } },
              ],
            },
            getsMessages: true,
          },
        })
      : [];

    const joined = new Map<string, string[]>();

    for (const { personId } of absences) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      joined.set(personId, await listPersonIds(db, personId));
    }

    const callers = new Map(
      absences.map(({ id, story }) => [
        id,
        readStory(story).findLast(({ step }) => step === "calling")?.personId,
      ]),
    );

    const people = await db.schoolPerson.findMany({
      where: { id: { in: [...callers.values()].flatMap((id) => id ?? []) } },
    });

    const nameOf = new Map(people.map((person) => [person.id, getFullName(person)]));

    const waiting = absences.map(({ message, person, ...absence }): WaitingAbsence => {
      const copies = message?.deliveries ?? null;
      const ids = joined.get(person.id) ?? [person.id];

      return {
        absenceId: absence.id,
        alarmedAt: absence.alarmedAt?.toISOString() ?? null,
        calling: nameOf.get(callers.get(absence.id) ?? "") ?? null,
        className: person.enrollments[0]?.schoolClass.name ?? null,
        heard: (copies ?? []).flatMap(({ answer: stored, id }) => {
          const answer = readAnswer(stored);

          return answer && (answer.words || answer.voice)
            ? [
                {
                  deliveryId: id,
                  hasVoice: answer.voice !== null,
                  words: answer.words ? unseal(answer.words) : null,
                },
              ]
            : [];
        }),
        initials: getInitials(person),
        name: getFullName(person),
        personId: person.id,
        phones: guardians
          .filter(({ childId }) => ids.includes(childId))
          .flatMap(({ adult, relation }) => {
            const phones = adult.contacts.filter(({ channel }) => PHONES.has(channel));

            return [...new Set(phones.map(({ address }) => address))].map((number) => ({
              name: getFullName(adult),
              number,
              relation,
              shown: showAddress({ address: number, place: school.place }),
            }));
          }),
        state: readState({ absence, copies }),
      };
    });

    return {
      absences: waiting.toSorted((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)),
      help: findPlace({ code: school.place }).childMissing ?? [],
      timeZone: school.timeZone,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/**
 * Whether a child is missing right now, for the frame of whoever answers for the school. It rings on every open
 * page of theirs, so it's asked often and answers little.
 */
export const seeAlarms = defineSchoolRead({
  area: "attendance",
  input: inSchool,
  name: "seeAlarms",
  output: z.object({
    alarms: z.array(
      z.object({
        absenceId: z.string(),
        className: z.string().nullable(),
        isTaken: z.boolean(),
        name: z.string(),
      }),
    ),
    /** Children whose family nobody could reach, or who hasn't answered. */
    waiting: z.int(),
  }),
  run: async ({ db, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const alarms = await db.absence.findMany({
      include: {
        person: {
          include: {
            enrollments: {
              include: { schoolClass: { select: { name: true } } },
              where: { endsOn: null, kind: "main" },
            },
          },
        },
      },
      orderBy: { alarmedAt: "asc" },
      where: { state: "alarm" },
    });

    return {
      alarms: alarms.map(({ id, person, story }) => {
        const calling = readStory(story).findLast(({ step }) => step === "calling");

        return {
          absenceId: id,
          className: person.enrollments[0]?.schoolClass.name ?? null,
          // Taken, it stops ringing for the time a call takes.
          isTaken:
            calling !== undefined && now.getTime() - calling.at.getTime() < 3 * NEXT_PERSON_MS,
          name: getFullName(person),
        };
      }),
      waiting: await db.absence.count({ where: { startsOn: today, state: "asked" } }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const onAbsence = z.strictObject({ absenceId: uuidSchema(), personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** "I'm calling": the others stop hearing of it, and the family sees who. */
export const callFamily = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence,
  name: "callFamily",
  output: z.object({}),
  run: async ({ actor, db, now }, { absenceId, personId }) => {
    const absence = await holdAbsence(db, absenceId);

    if (absence?.personId !== personId || absence.state === "closed") {
      return refuse("notFound");
    }

    const step = { at: now, personId: actor.personId, step: "calling" as const };
    await db.absence.update({
      data: { story: addToStory(absence, step) },
      where: { id: absenceId },
    });

    return { after: { calling: true }, before: null, output: {} };
  },
  target,
});

/**
 * Where the child is, in somebody's own words. It's the only thing that ends an alarm, besides the class
 * seeing them, and it closes an absence a person settled by phone.
 */
export const sayWhereTheyAre = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence.extend({ words: z.string().trim().min(1).max(MAX_WORDS) }),
  name: "sayWhereTheyAre",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { absenceId, personId, words }) => {
    const absence = await holdAbsence(db, absenceId);

    if (absence?.personId !== personId || absence.state === "closed") {
      return refuse("notFound");
    }

    const sealed = seal(words);
    const by = actor.personId;
    await closeAbsence({ absence, by, db, now, school, step: "found", words: sealed });

    return {
      after: { state: "closed", words: sealed },
      before: { state: absence.state },
      output: {},
    };
  },
  target,
});

/** The longest a family can say ahead by itself. A longer one is a talk with the school. */
const MOST_DAYS = 14;

/** A family says ahead that their child won't come, so the class already knows and nobody asks them. */
export const announceAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family"],
  input: z.strictObject({
    endsOn: z.iso.date(),
    personId: uuidSchema(),
    reason: z.enum(["other", "sick"]),
    startsOn: z.iso.date(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  name: "announceAbsence",
  output: z.object({ absenceId: z.string() }),
  run: async ({ db, now, school }, { endsOn, personId, reason, startsOn, words }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });
    const [from, to] = [toDate(startsOn), toDate(endsOn)];
    const days = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);

    if (from < today || days < 0 || days >= MOST_DAYS) {
      return refuse("wrongDays");
    }

    // Asked about already: what they say now answers that.
    const known = await db.absence.findUnique({
      where: { personStart: { personId, startsOn: from } },
    });

    if (known && known.state !== "announced") {
      return refuse("alreadyAsked");
    }

    const data = {
      endsOn: to,
      reason,
      state: "announced" as const,
      words: words ? seal(words) : null,
    };

    await db.absence.createMany({
      data: { ...data, personId, startsOn: from },
      skipDuplicates: true,
    });

    const { id } = await db.absence.update({
      data,
      where: { personStart: { personId, startsOn: from } },
    });

    return {
      after: { endsOn, reason, startsOn, words: data.words },
      before: known && { endsOn: toDay(known.endsOn), reason: known.reason, startsOn },
      output: { absenceId: id },
    };
  },
  target,
});
