import "server-only";
import { type Absence } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { seal } from "../access/seal";
import { oweSchoolWork } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";
import { listFamilies } from "../messages/write-message";
import { type StoryStep } from "./absence-story";
import { holdDayRolls } from "./excuse-marks";
import { addToCase, holdAbsence } from "./hold-absence";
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

/** One call to one adult who hears about the child, as a step of an absence that's still open. */
async function addCall(
  { actor, db, now }: { actor: { personId: string }; db: SchoolsDb; now: Date },
  { adultId, step, ...input }: z.output<typeof onCall> & { step: "calling" | "noAnswer" },
): Promise<void> {
  const absence = await holdOpen(db, input);
  await mustHear(db, { adultId, childId: absence.personId });
  await addToCase(db, { absence, steps: [{ adultId, at: now, personId: actor.personId, step }] });
}

/** "I'm calling": the others stop hearing of it, and the family sees who. */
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
 * seeing them, and it closes an absence a person settled by phone.
 */
export const sayWhereTheyAre = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence.extend({
    /** Who said it on the phone, and hears from us when it changes. */
    adultId: uuidSchema().optional(),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "sayWhereTheyAre",
  output: z.object({}),
  run: async ({ actor, db, now }, { adultId, words, ...input }) => {
    const absence = await holdOpen(db, input);
    const { day, id, personId, state } = absence;
    const sealed = seal(words);
    const by = actor.personId;

    if (adultId) {
      await mustHear(db, { adultId, childId: personId });
    }

    await addToCase(db, {
      absence,
      steps: [
        ...(adultId ? [{ adultId, at: now, personId: by, step: "reached" as const }] : []),
        { at: now, personId: by, step: "found", words: sealed },
      ],
    });

    await stopLooking(db, id);
    await closeEarlierAlarms({ by, day, db, now, personId });

    return { after: { state: "closed", words: sealed }, before: { state }, output: {} };
  },
  target,
});

/** That phone rang out: the child has nobody on them again, and the next number is the one to call. */
export const sayNoAnswer = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onCall,
  name: "sayNoAnswer",
  output: z.object({}),
  run: async (school, input) => {
    await addCall(school, { ...input, step: "noAnswer" });
    return { after: { answered: false }, before: null, output: {} };
  },
  target: ({ personId }) => ({ personOfSchool: personId }),
});

/**
 * What an adult said when the school called. "They don't know" is never an answer: on the day itself it's the same
 * alarm as when the family taps it, and "sick" or "on the way" never ends one.
 */
export const sayWhatTheySaid = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence.extend({
    /** Null when they heard it another way, such as from a sister. */
    adultId: uuidSchema().nullable(),
    said: z.enum(["later", "sick", "unknown"]),
  }),
  name: "sayWhatTheySaid",
  output: z.object({ isAlarm: z.boolean() }),
  run: async ({ actor, db, now, school }, { adultId, said, ...input }) => {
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

    if (said !== "sick" && !isToday) {
      return refuse("wrongDays");
    }

    if (state === "alarm" && said !== "unknown") {
      return refuse("isAlarm");
    }

    const by = { adultId: adultId ?? undefined, at: now, personId: actor.personId };
    const reached: StoryStep[] = adultId ? [{ ...by, step: "reached" }] : [];

    if (said === "unknown") {
      const isNew = state !== "alarm";

      await addToCase(db, {
        absence,
        steps: [...reached, ...(isNew ? [{ ...by, step: "alarm" as const }] : [])],
      });

      if (isNew) {
        await oweSchoolWork(db, { dueAt: now, kind: ALARM_WORK, rowId: id });
      }

      return { after: { said, state: "alarm" }, before: { state }, output: { isAlarm: true } };
    }

    const isoDay = toIsoDay(day);

    const step = await followExcuse({
      absence,
      answered: {
        ...by,
        choice: said,
        endsOn: isoDay,
        isByPhone: true,
        startsOn: isoDay,
        step: "announced",
      },
      db,
    });

    // A closed year keeps its marks, and there's nobody left to read it for: whoever said this just did.
    const after = await addToCase(db, {
      absence,
      steps: [...reached, { ...step, isUnread: false }],
    });

    await oweWait(db, { ...after, id, now });

    return { after: { said, state: after.state }, before: { state }, output: { isAlarm: false } };
  },
  // The others who answer for the school hear of an alarm now.
  starts: ({ output: { isAlarm } }) => {
    if (isAlarm) {
      startSendingMessages();
    }
  },
  target: ({ personId }) => ({ personOfSchool: personId }),
});
