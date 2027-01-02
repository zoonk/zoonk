import "server-only";
import { type Absence, type MessageDelivery, asc, desc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { unseal } from "../access/seal";
import { hereTodaySchema, readHereToday } from "../attendance/here-today";
import { getFirstName, getFullName, getInitials } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { mayOpenSickNotes } from "../messages/may-answer";
import { readAsks } from "../messages/message-asks";
import { nameAnswerFile } from "../messages/message-files";
import { toKeptId } from "../people/person-ids";
import { findPlace } from "../places/find-place";
import { type StoryStep, isSaid, readStory } from "./absence-story";
import { WITH_PLACES, findPlaceOn } from "./find-place-on";
import { findCalls } from "./plan-alarm";
import { listWaiting } from "./waiting-absences";
import { happenedSchema, listHappened } from "./what-happened";
import { WITH_MESSAGES } from "./who-heard";

const PHONES = new Set(["call", "text", "whatsapp"]);

const waitingSchema = z.object({
  absenceId: z.string(),
  /** Whoever is on the phone about them now, and with whom. No adult is in two. */
  calls: z.array(
    z.object({ adultId: z.string(), isYou: z.boolean(), name: z.string(), personId: z.string() }),
  ),
  /** The class they were in that day, wherever they've gone since or go next. */
  classId: z.string().nullable(),
  className: z.string().nullable(),
  /** The school day it's about. */
  day: z.iso.date(),
  /** What people call them: "Where is Omar?" */
  firstName: z.string(),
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
      /** The last call to them about it: nobody picked up, or they talked. Null while nobody called. */
      last: z
        .object({
          at: z.iso.datetime(),
          by: z.string().nullable(),
          how: z.enum(["called", "noAnswer", "reached"]),
        })
        .nullable(),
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
  /** How many steps its whole story has. An answer sends it back as what whoever gives it had seen. */
  steps: z.int(),
  story: z.array(happenedSchema),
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
      isSaid({ step })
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

const CALLS = { calling: "called", noAnswer: "noAnswer", reached: "reached" } as const;

const isCall = (step: StoryStep["step"]): step is keyof typeof CALLS => step in CALLS;

/** How the last call to one adult went. */
function readLastCall({
  adultId,
  nameOf,
  story,
}: {
  adultId: string;
  nameOf: ReadonlyMap<string, string>;
  story: readonly StoryStep[];
}): WaitingAbsence["phones"][number]["last"] {
  const last = story.findLast((one) => one.adultId === adultId && isCall(one.step));

  return last && isCall(last.step)
    ? {
        at: last.at.toISOString(),
        by: nameOf.get(last.personId ?? "") ?? null,
        how: CALLS[last.step],
      }
    : null;
}

/** The children nobody has heard about, with everything their families said. */
export const seeAbsences = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeAbsences",
  output: z.object({
    absences: z.array(waitingSchema),
    /** Whom the country says to call when a child can't be found. */
    help: z.array(z.object({ name: z.string(), phone: z.string() })),
    /** Whether they may write down what a family said, or only read it. */
    mayAnswer: z.boolean(),
    /** Whether the families' phones are theirs to call. Without them, no phone isn't the same as none on file. */
    mayCall: z.boolean(),
    /** Whether they open a paper that came with an answer. */
    mayOpenFiles: z.boolean(),
    timeZone: z.string(),
    today: z.iso.date(),
  }),
  run: async ({ actor, db, may, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const absences = await db.query.absences.findMany({
      orderBy: (row) => [desc(row.day), asc(row.createdAt)],
      where: listWaiting(today),
      with: { ...WITH_MESSAGES.with, person: WITH_PLACES },
    });

    // On a record that was joined to another it's still the same child: whom to call, and whether they're here.
    const personIds = absences.map(({ person }) => toKeptId(person));

    const mayCall = may("see", "contacts");

    const guardians = mayCall
      ? await db.query.guardians.findMany({
          orderBy: { createdAt: "asc" },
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
            story.flatMap(({ adultId, personId }) => [adultId ?? [], personId ?? []].flat()),
          ),
        },
      },
    });

    const nameOf = new Map(people.map((person) => [person.id, getFullName(person)]));

    const { timeZone } = school;
    const hereToday = await readHereToday({ db, personIds, timeZone, today });

    const waiting = absences.map(({ messages, person, ...absence }): WaitingAbsence => {
      const story = stories.get(absence.id) ?? [];
      const away = story.findLast(({ step }) => step === "away");
      const place = findPlaceOn(person, absence.day);
      const childId = toKeptId(person);
      const isToday = absence.day.getTime() === today.getTime();

      return {
        absenceId: absence.id,
        calls: findCalls({ now, story }).map(({ adultId, personId }) => ({
          adultId,
          isYou: personId === actor.personId,
          name: nameOf.get(personId) ?? "",
          personId,
        })),
        classId: place?.classId ?? null,
        className: place?.schoolClass.name ?? null,
        day: toIsoDay(absence.day),
        firstName: getFirstName(person),
        gradeKey: place?.gradeKey ?? null,
        heard: listHeard({ day: toIsoDay(absence.day), nameOf, story }),
        here: (isToday && hereToday.get(childId)) || null,
        initials: getInitials(person),
        lastSeenAt: away?.lastSeenAt?.toISOString() ?? null,
        name: getFullName(person),
        personId: childId,
        phones: guardians
          .filter(({ child }) => toKeptId(child) === childId)
          .flatMap(({ adult, relation }) => {
            const phones = adult.contacts.filter(({ channel }) => PHONES.has(channel));

            return [...new Set(phones.map(({ address }) => address))].map((number) => ({
              adultId: adult.id,
              last: readLastCall({ adultId: adult.id, nameOf, story }),
              name: getFullName(adult),
              number,
              relation,
              shown: showAddress({ address: number, place: school.place }),
            }));
          }),
        state: readState({ absence, copies: listCopies(messages), isToday }),
        steps: story.length,
        story: listHappened({ nameOf, story }),
      };
    });

    return {
      // Among those as urgent as each other, whoever nobody is calling comes first.
      absences: waiting.toSorted(
        (a, b) =>
          ORDER.indexOf(a.state) - ORDER.indexOf(b.state) ||
          Number(a.calls.length > 0) - Number(b.calls.length > 0),
      ),
      help: findPlace({ code: school.place }).childMissing ?? [],
      mayAnswer: may("change", "attendance"),
      mayCall,
      mayOpenFiles: mayOpenSickNotes(may),
      timeZone,
      today: toIsoDay(today),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
