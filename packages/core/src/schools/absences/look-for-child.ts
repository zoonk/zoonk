import "server-only";
import { type Absence } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { seal } from "../access/seal";
import { hurrySchoolWorks } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";
import { listFamilies } from "../messages/write-message";
import { type StoryStep, isSaid, readStory } from "./absence-story";
import { holdDayRolls } from "./excuse-marks";
import { addToCase, holdAbsence } from "./hold-absence";
import { findCalls } from "./plan-alarm";
import {
  ALARM_WORK,
  closeEarlierAlarms,
  followExcuse,
  oweWait,
  stopLooking,
} from "./settle-absence";

const MAX_WORDS = 1000;

const onAbsence = z.strictObject({ absenceId: uuidSchema(), personId: uuidSchema() });
const onCall = onAbsence.extend({ adultId: uuidSchema() });

/** How many steps the story had on the page somebody answers from (`steps`). */
const seenSteps = z.int().min(0);

const target = ({ personId }: { personId: string }) => ({ person: personId });

/** An open case of this child's, held. */
async function holdOpen(
  db: SchoolsDb,
  { absenceId, personId }: z.output<typeof onAbsence>,
): Promise<Absence> {
  const absence = await holdAbsence(db, absenceId);

  return absence?.personId !== personId || absence.state === "closed"
    ? refuse("notFound")
    : absence;
}

/** Only an adult who hears about this child, or anybody's id would end up in the child's story. */
async function mustHear(
  db: SchoolsDb,
  { adultId, childId }: { adultId: string; childId: string },
): Promise<void> {
  const { recipients } = await listFamilies(db, [childId]);

  if (!recipients.some(({ personId }) => personId === adultId)) {
    refuse("notFound");
  }
}

/** The next alert waits while somebody is on the phone, so it's worked out again once they aren't. */
function lookAgainNow(db: SchoolsDb, { id, now }: { id: string; now: Date }): Promise<void> {
  return hurrySchoolWorks(db, { dueAt: now, kind: ALARM_WORK, rowIds: [id] });
}

/**
 * One call to one adult who hears about the child, as a step of an absence that's still open. An adult somebody else
 * is talking to can't pick up, so neither a second call nor a "no answer" of it is written over that one.
 */
async function addCall(
  { actor, db, now }: { actor: { personId: string }; db: SchoolsDb; now: Date },
  { adultId, step, ...input }: z.output<typeof onCall> & { step: "calling" | "noAnswer" },
): Promise<Absence> {
  const absence = await holdOpen(db, input);
  await mustHear(db, { adultId, childId: absence.personId });
  const calls = findCalls({ now, story: readStory(absence.story) });

  if (calls.some((call) => call.adultId === adultId && call.personId !== actor.personId)) {
    return refuse("onThePhone");
  }

  await addToCase(db, { absence, steps: [{ adultId, at: now, personId: actor.personId, step }] });
  return absence;
}

/** Whoever else answers for the school hears now, if it's their turn. */
function alertNow({ output: { isAlarm } }: { output: { isAlarm: boolean } }): void {
  if (isAlarm) {
    startSendingMessages();
  }
}

/** "I'm calling", said before the phone rings: the others stop hearing of it, and the family sees who. */
export const callFamily = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onCall,
  name: "callFamily",
  output: z.object({}),
  run: async (school, input) => {
    await addCall(school, { ...input, step: "calling" });
    return { after: { calling: true }, before: null, output: {} };
  },
  target,
});

/**
 * Where the child is, in somebody's own words. It's the only thing that ends an alarm, besides the class
 * seeing them. Words that came before they had read them stay for somebody to read.
 */
export const sayWhereTheyAre = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence.extend({
    /** Who said it on the phone, and hears from us when it changes. */
    adultId: uuidSchema().optional(),
    seen: seenSteps,
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "sayWhereTheyAre",
  output: z.object({}),
  run: async ({ actor, db, now }, { adultId, seen, words, ...input }) => {
    const absence = await holdOpen(db, input);
    const { day, id, personId, state } = absence;
    const news = readStory(absence.story).slice(seen);

    // A class had them since, and they're gone again: where they were before that ends nothing.
    if (news.some(({ lastSeenAt }) => lastSeenAt)) {
      return refuse("isAlarm");
    }

    const sealed = seal(words);
    const by = actor.personId;

    if (adultId) {
      await mustHear(db, { adultId, childId: personId });
    }

    const isUnread = news.some((one) => one.isUnread || one.isUnsure);

    const after = await addToCase(db, {
      absence,
      steps: [
        ...(adultId ? [{ adultId, at: now, personId: by, step: "reached" as const }] : []),
        { at: now, isUnread, personId: by, step: "found", words: sealed },
      ],
    });

    await stopLooking(db, id);
    await closeEarlierAlarms({ by, day, db, now, personId });

    return { after: { state: after.state, words: sealed }, before: { state }, output: {} };
  },
  target,
});

/** That phone rang out: whoever called isn't on it anymore, and the next number is the one to call. */
export const sayNoAnswer = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onCall,
  name: "sayNoAnswer",
  output: z.object({ isAlarm: z.boolean() }),
  run: async (school, input) => {
    const { id, state } = await addCall(school, { ...input, step: "noAnswer" });
    const isAlarm = state === "alarm";

    if (isAlarm) {
      await lookAgainNow(school.db, { id, now: school.now });
    }

    return { after: { answered: false }, before: null, output: { isAlarm } };
  },
  starts: alertNow,
  target: ({ personId }) => ({ personOfSchool: personId }),
});

/**
 * What an adult said when the school called. "They don't know" is never an answer: on the day itself it's the same
 * alarm as when the family taps it, and nothing else said here ends one, whatever its words are. It settles what
 * whoever wrote it had read, so what the family said meanwhile is shown to them first.
 */
export const sayWhatTheySaid = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence.extend({
    /** Null when they heard it another way, such as from a sister. */
    adultId: uuidSchema().nullable(),
    said: z.enum(["later", "other", "sick", "unknown"]),
    seen: seenSteps,
    words: z.string().trim().max(MAX_WORDS).default(""),
  }),
  name: "sayWhatTheySaid",
  output: z.object({ isAlarm: z.boolean() }),
  run: async ({ actor, db, now, school }, { adultId, said, seen, words, ...input }) => {
    const found = await db.query.absences.findFirst({ where: { id: input.absenceId } });

    if (found?.personId !== input.personId) {
      return refuse("notFound");
    }

    // Rolls are held before cases, as a class's attendance does.
    await holdDayRolls(db, found);
    const absence = await holdOpen(db, input);
    const { day, id, personId, state } = absence;
    const isToday = day.getTime() === getSchoolDay({ now, timeZone: school.timeZone }).getTime();

    if (adultId) {
      await mustHear(db, { adultId, childId: personId });
    }

    const isAlarm = state === "alarm";

    if (isAlarm && said !== "unknown") {
      return refuse("isAlarm");
    }

    // Nobody begins to look for a child about a day that's over. Whoever still does may hear it again.
    if (!isToday && (said === "later" || (said === "unknown" && !isAlarm))) {
      return refuse("wrongDays");
    }

    if (
      said !== "unknown" &&
      readStory(absence.story)
        .slice(seen)
        .some((step) => isSaid(step))
    ) {
      return refuse("news");
    }

    const by = { adultId: adultId ?? undefined, at: now, personId: actor.personId };
    const reached: StoryStep[] = adultId ? [{ ...by, step: "reached" }] : [];

    if (said === "unknown") {
      await addToCase(db, {
        absence,
        steps: [...reached, ...(isAlarm ? [] : [{ ...by, step: "alarm" as const }])],
      });

      await lookAgainNow(db, { id, now });

      return { after: { said, state: "alarm" }, before: { state }, output: { isAlarm: true } };
    }

    const isoDay = toIsoDay(day);
    const sealed = words ? seal(words) : null;

    const step = await followExcuse({
      absence,
      answered: {
        ...by,
        choice: said,
        endsOn: isoDay,
        isByPhone: true,
        startsOn: isoDay,
        step: "announced",
        words: sealed,
      },
      db,
    });

    // A closed year keeps its marks, and there's nobody left to read it for: whoever said this just did.
    const after = await addToCase(db, {
      absence,
      steps: [...reached, { ...step, isUnread: false }],
    });

    await oweWait(db, { ...after, id, now });

    return {
      after: { said, state: after.state, ...(sealed && { words: sealed }) },
      before: { state },
      output: { isAlarm: false },
    };
  },
  starts: alertNow,
  target: ({ personId }) => ({ personOfSchool: personId }),
});
