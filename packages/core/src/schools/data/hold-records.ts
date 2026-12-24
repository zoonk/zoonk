import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listWholePerson } from "../people/person-ids";

/** The one lock of every hold and deletion of a school's records, held until the transaction ends. */
export async function lockRecords(
  db: Pick<SchoolsDb, "$queryRaw">,
  schoolId: string,
): Promise<void> {
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`schoolRecords:${schoolId}`}, 0))::text`;
}

/** Its last day counts whole, wherever the school is. */
function firstDayHeld(now: Date): Date {
  return new Date(now.getTime() - 2 * MS_PER_DAY);
}

/** The ones that stop a deletion now. */
export function heldNow(now: Date) {
  return { endedAt: null, until: { gte: firstDayHeld(now) } };
}

export type Held = { everyone: boolean; ids: string[] };

/** Whose records nobody may delete now, with every row a joined person has. */
export async function readHeld(
  db: Pick<SchoolsDb, "$queryRaw">,
  { now, schoolId }: { now: Date; schoolId: string },
): Promise<Held> {
  const rows = await db.$queryRaw<{ id: string | null }[]>`
    SELECT person.id FROM record_holds AS hold
    LEFT JOIN school_people AS named ON named.id = hold.person_id
    LEFT JOIN school_people AS person ON person.school_id = hold.school_id
      AND COALESCE(person.merged_into_id, person.id) = COALESCE(named.merged_into_id, named.id)
    WHERE hold.school_id = ${schoolId}::uuid AND hold.ended_at IS NULL
      AND hold.until >= ${firstDayHeld(now)}::date`;

  return {
    everyone: rows.some(({ id }) => id === null),
    ids: rows.map(({ id }) => id).filter((id) => id !== null),
  };
}

/** Whether these records are on their way out already, theirs or some of everyone's. */
async function isBeingDeleted(
  db: SchoolsDb,
  { now, personId, schoolId }: { now: Date; personId: string | null; schoolId: string },
): Promise<boolean> {
  const begun = await db.schoolDue.findMany({
    where: { begunAt: { not: null }, kind: { in: ["deleteSchool", "forgetChild"] }, schoolId },
  });

  if (begun.length === 0 || personId === null) {
    return begun.length > 0;
  }

  const ids = await listWholePerson(db, personId);

  // The rest of a school goes around whoever is held already.
  if (begun.some(({ kind }) => kind === "deleteSchool")) {
    const held = await readHeld(db, { now, schoolId });
    return !ids.some((id) => held.ids.includes(id));
  }

  const childIds = begun.map(({ rowId }) => rowId);

  const family = await db.guardian.count({
    where: {
      adultId: { in: ids },
      child: { OR: [{ id: { in: childIds } }, { mergedIntoId: { in: childIds } }] },
    },
  });

  return family > 0 || ids.some((id) => childIds.includes(id));
}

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
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, db, now, school }, { askedBy, personId, until, why }) => {
    await lockRecords(db, school.id);

    if (until < getIsoDay({ now, timeZone: school.timeZone })) {
      return refuse("past");
    }

    if (await isBeingDeleted(db, { now, personId, schoolId: school.id })) {
      return refuse("beingDeleted");
    }

    const { id } = await db.recordHold.create({
      data: { askedBy, madeById: actor.personId, personId, until: new Date(until), why },
    });

    return { after: { askedBy, until, why }, before: null, output: { id } };
  },
  target: ({ personId, schoolId }) => (personId ? { person: personId } : { school: schoolId }),
  // A batch of a deletion on its way ends first.
  timeout: 30_000,
});

export const endHold = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "exports",
  input: z.strictObject({ holdId: uuidSchema(), schoolId: uuidSchema() }),
  name: "endHold",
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
