import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { CHILD_RECORDS, type Forgotten } from "./child-records";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetFamilyHistory } from "./forget-history";

/** What the school wrote about someone, beside their grades and attendance. */
const ABOUT_THEM = ["asks", "care", "contacts", "custody", "health", "learning", "notes"] as const;

type Whose = { heldIds: readonly string[]; ids: readonly string[] };

/** Everyone whose last class ended before a day, with each record that was joined to theirs. */
async function findWhoLeft(
  db: SchoolsDb,
  { before, heldIds, schoolId }: { before: Date; heldIds: readonly string[]; schoolId: string },
): Promise<string[]> {
  const rows = (
    await db.execute<{ ids: string[] }>(sql`
    SELECT array_agg(DISTINCT person.id) AS ids FROM school_people AS person
    JOIN enrollments ON enrollments.person_id = COALESCE(person.merged_into_id, person.id)
    JOIN school_classes ON school_classes.id = enrollments.class_id
    JOIN school_years ON school_years.id = school_classes.year_id
    WHERE person.school_id = ${schoolId}::uuid
    GROUP BY COALESCE(person.merged_into_id, person.id)
    HAVING max(COALESCE(enrollments.ends_on, school_years.ends_on)) < ${before}::date
      AND NOT (array_agg(person.id) && ${sql.param([...heldIds])}::uuid[])`)
  ).rows;

  return rows.flatMap(({ ids }) => ids);
}

/** Adults the school knew only for these children: no other child and no job there. */
async function findWhoGoes(db: SchoolsDb, { heldIds, ids }: Whose): Promise<Forgotten> {
  const adults = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: {
      NOT: { children: { childId: { notIn: [...ids] } } },
      children: true,
      enrollments: false,
      id: { notIn: [...heldIds] },
      roles: false,
    },
    with: {
      deliveries: { columns: { id: true }, limit: 1 },
      messagesSent: { columns: { id: true }, limit: 1 },
    },
  });

  const adultIds = adults.map(({ id }) => id);

  const goneIds = adults
    .filter(({ deliveries, messagesSent }) => deliveries.length + messagesSent.length === 0)
    .map(({ id }) => id);

  const wordsStay = adultIds.filter((id) => !goneIds.includes(id));
  return { adultIds, goneIds, heldIds, ids: [...ids], tiedIds: wordsStay };
}

/** What each table does when these people are forgotten, one after another. */
export async function forgetTables(
  db: SchoolsDb,
  { isOld, who }: { isOld: boolean; who: Forgotten },
): Promise<number> {
  let count = 0;

  for (const place of Object.values(CHILD_RECORDS)) {
    if (typeof place !== "string" && (place.whenOld || !isOld)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const done = await place.forget(db, who);
      count += done.rowCount ?? 0;
    }
  }

  return count;
}

/**
 * Forgets what the school wrote about students who left long ago, their families and their phones. Their name,
 * classes, grades and attendance stay: they're what a school has to be able to prove years later.
 */
export async function forgetWhoLeft({
  before,
  ...deleting
}: Deleting & { before: Date }): Promise<number> {
  const { schoolId } = deleting;

  const find = async ({ db, heldIds }: { db: SchoolsDb; heldIds: string[] }) =>
    findWhoGoes(db, { heldIds, ids: await findWhoLeft(db, { before, heldIds, schoolId }) });

  const found = await deleteBatch(deleting, find);

  if (!found || found.ids.length === 0) {
    return 0;
  }

  const { adultIds, ids } = found;
  await forgetFamilyHistory({ adultIds, areas: ABOUT_THEM, ids, ...deleting });

  const count = await deleteBatch(deleting, async (batch) =>
    forgetTables(batch.db, { isOld: true, who: await find(batch) }),
  );

  return count ?? 0;
}

/** The same for one student whose family asked, with everything else about them that isn't proof. */
export async function forgetChildAndFamily({
  now,
  schoolId,
  ...whose
}: Whose & { now: Date; schoolId: string }): Promise<void> {
  const who = await workInSchool(schoolId, ({ db }) => findWhoGoes(db, whose));

  if (who) {
    const { adultIds, ids } = who;
    // Before the rows that find whose it is.
    await forgetFamilyHistory({ adultIds, ids, isBegun: true, now, schoolId });
    await workInSchool(schoolId, ({ db }) => forgetTables(db, { isOld: false, who }));
  }
}
