import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listWholePerson } from "../people/person-ids";

const MAX_WHY = 300;
const MAX_ASKED_BY = 120;

const holdSchema = z.strictObject({
  /** Who needs them kept, such as a court or a lawyer. */
  askedBy: z.string().trim().min(1).max(MAX_ASKED_BY),
  /** Null for everyone's. */
  personId: uuidSchema().nullable(),
  schoolId: uuidSchema(),
  /** The last day it holds. */
  until: z.iso.date(),
  why: z.string().trim().min(1).max(MAX_WHY),
});

/** Keeps one student's records, or everyone's, from being deleted until a day. */
export const holdRecords = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "exports",
  input: holdSchema,
  name: "holdRecords",
  notOnPhone: "records",
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, db, now, school }, { askedBy, personId, until, why }) => {
    if (until < getIsoDay({ now, timeZone: school.timeZone })) {
      return refuse("past");
    }

    if (personId && !(await db.schoolPerson.findUnique({ where: { id: personId } }))) {
      return refuse("notFound");
    }

    const { id } = await db.recordHold.create({
      data: { askedBy, madeById: actor.personId, personId, until: new Date(until), why },
    });

    return { after: { askedBy, until, why }, before: null, output: { id } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const endHold = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "exports",
  input: z.strictObject({ holdId: uuidSchema(), schoolId: uuidSchema() }),
  name: "endHold",
  notOnPhone: "records",
  output: z.object({}),
  run: async ({ db, now }, { holdId }) => {
    const { count } = await db.recordHold.updateMany({
      data: { endedAt: now },
      where: { endedAt: null, id: holdId },
    });

    return count === 0
      ? refuse("notFound")
      : { after: { held: false }, before: { held: true }, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const DAY_MS = 86_400_000;

/** The ones that stop a deletion now. Its last day counts whole, wherever the school is. */
export function heldNow(now: Date) {
  return { endedAt: null, until: { gte: new Date(now.getTime() - 2 * DAY_MS) } };
}

export type Held = { everyone: boolean; ids: string[] };

/** Whose records nobody may delete now, with every row a joined person has. */
export async function readHeld(db: SchoolsDb, now: Date): Promise<Held> {
  const holds = await db.recordHold.findMany({ where: heldNow(now) });
  const ids: string[] = [];

  for (const personId of holds.flatMap((hold) => hold.personId ?? [])) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection, and holds are few.
    ids.push(...(await listWholePerson(db, personId)));
  }

  return { everyone: holds.some(({ personId }) => personId === null), ids };
}
