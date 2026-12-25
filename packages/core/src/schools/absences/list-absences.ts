import "server-only";
import { type Absence, type MessageDelivery, asc, desc, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { unseal } from "../access/seal";
import { hereTodaySchema, readHereToday } from "../attendance/here-today";
import { getFullName, getInitials } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { mayOpenSickNotes } from "../messages/may-answer";
import { readAsks } from "../messages/message-asks";
import { nameAnswerFile } from "../messages/message-files";
import { findPlace } from "../places/find-place";
import { type StoryStep, readStory } from "./absence-story";
import { WITH_PLACES, findPlaceOn } from "./find-place-on";
import { NEXT_PERSON_MS } from "./plan-alarm";
import { listWaiting } from "./waiting-absences";
import { WITH_MESSAGES } from "./who-heard";

const inSchool = z.strictObject({ schoolId: uuidSchema() });
const PHONES = new Set(["call", "text", "whatsapp"]);

const waitingSchema = z.object({
  absenceId: z.string(),
  /** Whoever said they're calling. */
  calling: z.string().nullable(),
  /** The class they were in that day, wherever they've gone since or go next. */
  classId: z.string().nullable(),
  className: z.string().nullable(),
  /** The school day it's about. */
  day: z.iso.date(),
  /** Their own, in a class of several. */
  gradeKey: z.string().nullable(),
  /** Everything the family said, in order. */
  heard: z.array(
    z.object({
      at: z.iso.datetime(),
      choice: z.enum(["later", "other", "sick", "unknown"]).nullable(),
      deliveryId: z.string().nullable(),
      /** The name that opens the paper they sent then. */
      file: z.string().nullable(),
      hasVoice: z.boolean(),
      /** They wrote it that day, and it may be about something else. */
      isUnsure: z.boolean(),
      name: z.string().nullable(),
      /** Its place in the story, which opens the recording. */
      step: z.int(),
      /** The last day it's about, when that's a later one. */
      until: z.iso.date().nullable(),
      words: z.string().nullable(),
    }),
  ),
  /** A class has them today all the same, so somebody finds out who is right. */
  here: hereTodaySchema.nullable(),
  initials: z.string(),
  /** When a class last had them, for someone who was at school that day and then wasn't. */
  lastSeenAt: z.iso.datetime().nullable(),
  name: z.string(),
  personId: z.string(),
  /** Whom to call, in the order the school wrote them. */
  phones: z.array(
    z.object({
      adultId: z.string(),
      /** Somebody at school talked with them about it. */
      isReached: z.boolean(),
      name: z.string(),
      number: z.string(),
      relation: z.string(),
      shown: z.string(),
    }),
  ),
  /**
   * How far the message got: `alarm`, words of the family's that a person has to read, nobody to tell, a day
   * nobody asked about in time, on its way, sent, opened, or that the family said they're coming later and they
   * aren't here yet.
   */
  state: z.enum([
    "alarm",
    "later",
    "nobody",
    "notAsked",
    "opened",
    "sent",
    "toRead",
    "unreached",
    "waiting",
  ]),
});
export type WaitingAbsence = z.output<typeof waitingSchema>;

type State = WaitingAbsence["state"];

/**
 * A child nobody can place, then what a family wrote and nobody has settled, since it may say the same, then
 * whoever must be called and those whose family may still answer.
 */
const ORDER: State[] = [
  "alarm",
  "toRead",
  "nobody",
  "unreached",
  "opened",
  "sent",
  "waiting",
  "later",
  "notAsked",
];

type Copy = Pick<MessageDelivery, "openedAt" | "personId" | "state">;

function readState({
  absence: { state },
  copies,
  isToday,
}: {
  absence: Pick<Absence, "state">;
  /** Null before anybody was asked. */
  copies: readonly Copy[] | null;
  isToday: boolean;
}): State {
  if (state === "alarm" || state === "toRead") {
    return state;
  }

  if (state === "explained" || state === "announced") {
    return "later";
  }

  if (copies === null) {
    return isToday ? "waiting" : "notAsked";
  }

  if (copies.length === 0) {
    return "nobody";
  }

  if (copies.some(({ openedAt }) => openedAt)) {
    return "opened";
  }

  if (copies.some((copy) => copy.state === "sent" || copy.state === "sending")) {
    return "sent";
  }

  return copies.every((copy) => copy.state === "unreached" || copy.state === "stopped")
    ? "unreached"
    : "waiting";
}

/** Each adult's newest question. Null before anybody was asked. */
function listCopies(
  messages: readonly { asks: unknown; deliveries: readonly Copy[] }[],
): Copy[] | null {
  const questions = messages.filter(({ asks }) => readAsks(asks)?.kind === "absence");
  const copies = questions.flatMap(({ deliveries }) => deliveries);

  return questions.length === 0
    ? null
    : [...new Map(copies.map((copy) => [copy.personId, copy])).values()];
}

function listHeard({
  day,
  nameOf,
  story,
}: {
  day: string;
  nameOf: ReadonlyMap<string, string>;
  story: StoryStep[];
}) {
  return story.flatMap(
    (
      { at, choice, deliveryId, endsOn, file, isUnsure = false, personId, step, voice, words },
      index,
    ) =>
      step === "answered" || step === "announced"
        ? [
            {
              at: at.toISOString(),
              choice: choice ?? null,
              deliveryId: deliveryId ?? null,
              file: file ? nameAnswerFile({ pathname: file, place: index, which: "file" }) : null,
              hasVoice: Boolean(voice),
              isUnsure,
              name: nameOf.get(personId ?? "") ?? null,
              step: index,
              until: endsOn && endsOn > day ? endsOn : null,
              words: words ? unseal(words) : null,
            },
          ]
        : [],
  );
}

/** The children nobody has heard about, with everything their families said. */
export const seeAbsences = defineSchoolRead({
  area: "attendance",
  input: inSchool,
  name: "seeAbsences",
  output: z.object({
    absences: z.array(waitingSchema),
    /** Whom the country says to call when a child can't be found. */
    help: z.array(z.object({ name: z.string(), phone: z.string() })),
    /** Whether they open a paper that came with an answer. */
    mayOpenFiles: z.boolean(),
    timeZone: z.string(),
    today: z.iso.date(),
  }),
  run: async ({ db, may, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const absences = await db.query.absences.findMany({
      orderBy: (row) => [desc(row.day), asc(row.createdAt)],
      where: listWaiting(today),
      with: { ...WITH_MESSAGES.with, person: WITH_PLACES },
    });

    const personIds = absences.map(({ personId }) => personId);

    const guardians = may("see", "contacts")
      ? await db.query.guardians.findMany({
          orderBy: { createdAt: "asc", id: "asc" },
          where: {
            child: { OR: [{ id: { in: personIds } }, { mergedIntoId: { in: personIds } }] },
            getsMessages: true,
          },
          with: {
            adult: { with: { contacts: { orderBy: { createdAt: "asc" } } } },
            child: { columns: { id: true, mergedIntoId: true } },
          },
        })
      : [];

    const stories = new Map(absences.map(({ id, story }) => [id, readStory(story)]));

    const people = await db.query.schoolPeople.findMany({
      where: {
        id: {
          in: [...stories.values()].flatMap((story) =>
            story.flatMap(({ personId }) => personId ?? []),
          ),
        },
      },
    });

    const nameOf = new Map(people.map((person) => [person.id, getFullName(person)]));

    const { timeZone } = school;
    const hereToday = await readHereToday({ db, personIds, timeZone, today });

    const waiting = absences.map(({ messages, person, ...absence }): WaitingAbsence => {
      const story = stories.get(absence.id) ?? [];
      const calling = story.findLast(({ step }) => step === "calling")?.personId;
      const away = story.findLast(({ step }) => step === "away");
      const reached = new Set(story.map(({ adultId }) => adultId));
      const place = findPlaceOn(person, absence.day);
      const isToday = absence.day.getTime() === today.getTime();

      return {
        absenceId: absence.id,
        calling: nameOf.get(calling ?? "") ?? null,
        classId: place?.classId ?? null,
        className: place?.schoolClass.name ?? null,
        day: toIsoDay(absence.day),
        gradeKey: place?.gradeKey ?? null,
        heard: listHeard({ day: toIsoDay(absence.day), nameOf, story }),
        here: (isToday && hereToday.get(person.id)) || null,
        initials: getInitials(person),
        lastSeenAt: away?.lastSeenAt?.toISOString() ?? null,
        name: getFullName(person),
        personId: person.id,
        phones: guardians
          .filter(({ child }) => (child.mergedIntoId ?? child.id) === person.id)
          .flatMap(({ adult, relation }) => {
            const phones = adult.contacts.filter(({ channel }) => PHONES.has(channel));

            return [...new Set(phones.map(({ address }) => address))].map((number) => ({
              adultId: adult.id,
              isReached: reached.has(adult.id),
              name: getFullName(adult),
              number,
              relation,
              shown: showAddress({ address: number, place: school.place }),
            }));
          }),
        state: readState({ absence, copies: listCopies(messages), isToday }),
      };
    });

    return {
      absences: waiting.toSorted((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)),
      help: findPlace({ code: school.place }).childMissing ?? [],
      mayOpenFiles: mayOpenSickNotes(may),
      timeZone,
      today: toIsoDay(today),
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
    /**
     * Children whose family nobody could reach, hasn't answered, or wrote what nobody settled, and whoever was to
     * come later and isn't here yet.
     */
    waiting: z.int(),
  }),
  run: async ({ db, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const alarms = await db.query.absences.findMany({
      orderBy: { day: "desc" },
      where: { AND: [listWaiting(today)], state: "alarm" },
      with: { person: WITH_PLACES },
    });

    // A child missing since yesterday is one child.
    const byChild = [...new Map(alarms.toReversed().map((one) => [one.personId, one])).values()];

    return {
      alarms: byChild.map(({ day, id, person, story }) => {
        const calling = readStory(story).findLast(({ step }) => step === "calling");

        return {
          absenceId: id,
          className: findPlaceOn(person, day)?.schoolClass.name ?? null,
          // Taken, it stops ringing for the time a call takes.
          isTaken:
            calling !== undefined && now.getTime() - calling.at.getTime() < 3 * NEXT_PERSON_MS,
          name: getFullName(person),
        };
      }),
      waiting: await db.$count(
        tables.absences,
        matching.absences({ AND: [listWaiting(today)], state: { ne: "alarm" } }),
      ),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
