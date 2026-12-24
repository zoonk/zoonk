import "server-only";
import { type Absence } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { seal } from "../access/seal";
import { listFamilies } from "../messages/write-message";
import { addToCase, holdAbsence } from "./hold-absence";
import { closeEarlierAlarms, stopLooking } from "./settle-absence";

const MAX_WORDS = 1000;

const onAbsence = z.strictObject({ absenceId: uuidSchema(), personId: uuidSchema() });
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

/** "I'm calling": the others stop hearing of it, and the family sees who. */
export const callFamily = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "attendance",
  input: onAbsence,
  name: "callFamily",
  output: z.object({}),
  run: async ({ actor, db, now }, input) => {
    const absence = await holdOpen(db, input);

    await addToCase(db, {
      absence,
      steps: [{ at: now, personId: actor.personId, step: "calling" }],
    });

    return { after: { calling: true }, before: null, output: {} };
  },
  target,
});

/** They talked with this adult on the phone, who hears from us when what they were told changes. */
export const sayWhoAnswered = defineSchoolChange({
  area: "attendance",
  input: onAbsence.extend({ adultId: uuidSchema() }),
  name: "sayWhoAnswered",
  output: z.object({}),
  run: async ({ actor, db, now }, { adultId, ...input }) => {
    const absence = await holdOpen(db, input);
    const { recipients } = await listFamilies(db, [absence.personId]);

    if (!recipients.some(({ personId }) => personId === adultId)) {
      return refuse("notFound");
    }

    await addToCase(db, {
      absence,
      steps: [{ adultId, at: now, personId: actor.personId, step: "reached" }],
    });

    return { after: { reached: adultId }, before: null, output: {} };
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
  run: async ({ actor, db, now }, { words, ...input }) => {
    const absence = await holdOpen(db, input);
    const { day, id, personId, state } = absence;
    const sealed = seal(words);
    const by = actor.personId;

    await addToCase(db, {
      absence,
      steps: [{ at: now, personId: by, step: "found", words: sealed }],
    });

    await stopLooking(db, id);
    await closeEarlierAlarms({ by, day, db, now, personId });

    return { after: { state: "closed", words: sealed }, before: { state }, output: {} };
  },
  target,
});
