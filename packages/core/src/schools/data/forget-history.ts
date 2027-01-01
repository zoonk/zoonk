import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolArea } from "../access/areas";
import { type OwnerDb, deleteAsOwner } from "./as-owner";
import { type Deleting, findHeldIds } from "./delete-batch";

/** The history is only the owner's to change, so its batch asks for the holds by itself. */
async function changeHistory(
  deleting: Deleting,
  run: (input: { db: OwnerDb; heldIds: string[] }) => Promise<number>,
): Promise<number> {
  return deleteAsOwner(async (db) => {
    const heldIds = await findHeldIds(db, deleting);
    return heldIds ? run({ db, heldIds }) : 0;
  });
}

/**
 * Nobody held is who it's about or who did it, or is in what it says of a whole class, where an attendance and a list
 * of grades name each student by their place in the class.
 */
const isNobodyHeld = (heldIds: string[]) => sql`
  NOT COALESCE(person_id = ANY(${sql.param(heldIds)}::uuid[]), false)
  AND NOT COALESCE(actor_id = ANY(${sql.param(heldIds)}::uuid[]), false)
  AND NOT EXISTS (
    SELECT 1 FROM enrollments AS place
    WHERE place.school_id = school_history.school_id AND place.person_id = ANY(${sql.param(heldIds)}::uuid[])
      AND (position(place.id::text IN before::text) > 0 OR position(place.id::text IN after::text) > 0)
  )`;

/**
 * What the history says of records that are gone goes with them. Who saw or changed them and when stays, since
 * that's what a history is for.
 */
export async function forgetWhatHistorySays({
  areas,
  before,
  endedBefore,
  personIds,
  ...deleting
}: Deleting & {
  areas: readonly SchoolArea[];
  /** Only what was written before it. */
  before?: Date;
  /** Only what's about a class whose year ended before it, whenever it was written. */
  endedBefore?: Date;
  /** Whose, or nobody's in particular for everything of those areas. */
  personIds?: readonly string[];
}): Promise<number> {
  return changeHistory(deleting, ({ db, heldIds }) =>
    db
      .execute<object>(sql`
      UPDATE school_history SET before = NULL, after = NULL
      WHERE school_id = ${deleting.schoolId}::uuid AND area = ANY(${sql.param([...areas])}::text[])
        AND (before IS NOT NULL OR after IS NOT NULL)
        AND (${before ?? null}::timestamp IS NULL OR created_at < ${before ?? null}::timestamp)
        AND (${endedBefore ?? null}::date IS NULL OR COALESCE((
          SELECT school_years.ends_on FROM school_classes
          JOIN school_years ON school_years.id = school_classes.year_id
          WHERE school_classes.id = school_history.class_id
        ), created_at::date) < ${endedBefore ?? null}::date)
        AND (${personIds === undefined} OR person_id = ANY(${sql.param([...(personIds ?? [])])}::uuid[]))
        AND ${isNobodyHeld(heldIds)}`)
      .then(({ rowCount }) => rowCount ?? 0),
  );
}

/** What was said of an absence. That the child was away, and why it's excused, is attendance and stays. */
export async function forgetAbsenceWords({
  before,
  ...deleting
}: Deleting & { before: Date }): Promise<number> {
  return changeHistory(deleting, ({ db, heldIds }) =>
    db
      .execute<object>(sql`
      UPDATE school_history SET after = after - 'words'
      WHERE school_id = ${deleting.schoolId}::uuid AND area = 'attendance' AND created_at < ${before}::timestamp
        AND jsonb_exists(after, 'words')
        AND ${isNobodyHeld(heldIds)}`)
      .then(({ rowCount }) => rowCount ?? 0),
  );
}

/** Where the history says what a school has to prove. A family's own words about an absence aren't that. */
const PROOF = ["attendance", "classes", "marks", "people", "results"] as const;

/** The same for one student and the adults who go with them, whatever the area and the time. */
export async function forgetChildHistory({
  adultIds,
  ids,
  schoolId,
}: {
  adultIds: readonly string[];
  ids: readonly string[];
  schoolId: string;
}): Promise<void> {
  await deleteAsOwner(async (db) => {
    await db.execute(sql`
      UPDATE school_history SET before = NULL, after = NULL
      WHERE school_id = ${schoolId}::uuid AND (person_id = ANY(${sql.param([...adultIds])}::uuid[])
        OR (person_id = ANY(${sql.param([...ids])}::uuid[]) AND area <> ALL(${sql.param([...PROOF])}::text[])))`);

    await db.execute(sql`
      UPDATE school_history SET before = before - 'words', after = after - 'words'
      WHERE school_id = ${schoolId}::uuid AND person_id = ANY(${sql.param([...ids])}::uuid[])`);
  });
}

/** An answer to a message that went to a whole class names nobody, so it's found by the copy it answers. */
export async function forgetDeliveryHistory({
  deliveryIds,
  schoolId,
}: {
  deliveryIds: readonly string[];
  schoolId: string;
}): Promise<void> {
  await deleteAsOwner((db) =>
    db.execute<object>(sql`
      UPDATE school_history SET before = NULL, after = NULL
      WHERE school_id = ${schoolId}::uuid AND target_id = ANY(${sql.param([...deliveryIds])}::uuid[])`),
  );
}

/** The rows themselves, once the place's time for them is over. */
export async function forgetOldHistory({
  before,
  ...deleting
}: Deleting & { before: Date }): Promise<number> {
  return changeHistory(deleting, ({ db, heldIds }) =>
    db
      .execute<object>(sql`
      DELETE FROM school_history
      WHERE school_id = ${deleting.schoolId}::uuid AND created_at < ${before}::timestamp
        AND ${isNobodyHeld(heldIds)}`)
      .then(({ rowCount }) => rowCount ?? 0),
  );
}
