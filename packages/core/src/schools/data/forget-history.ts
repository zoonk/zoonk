import "server-only";
import { sql } from "@zoonk/db";
import { AREA_NAMES, type SchoolArea } from "../access/areas";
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
 * Nobody held is who it's about or who did it, or is in what it says of many at once, which names each by their own id
 * or by their place in a class. An answer to a message names only the copy it answers, so that's asked who it's about.
 */
const isNobodyHeld = (heldIds: string[]) => sql`
  NOT COALESCE(person_id = ANY(${sql.param(heldIds)}::uuid[]), false)
  AND NOT COALESCE(actor_id = ANY(${sql.param(heldIds)}::uuid[]), false)
  AND NOT EXISTS (
    SELECT 1 FROM (
      SELECT unnest(${sql.param(heldIds)}::uuid[]) AS id
      UNION ALL SELECT id FROM enrollments WHERE person_id = ANY(${sql.param(heldIds)}::uuid[])
    ) AS held
    WHERE position(held.id::text IN before::text) > 0 OR position(held.id::text IN after::text) > 0
  )
  AND NOT EXISTS (
    SELECT 1 FROM message_deliveries AS delivery
    WHERE delivery.id = target_id AND (
      delivery.person_id = ANY(${sql.param(heldIds)}::uuid[])
      OR delivery.child_ids && ${sql.param(heldIds)}::uuid[]
    )
  )`;

type Which = Deleting & {
  areas: readonly SchoolArea[];
  /** Only what was written before it. */
  before?: Date;
  /** Whose, or nobody's in particular for everything of those areas. */
  personIds?: readonly string[];
};

const isWhich = ({ areas, before, personIds, schoolId }: Which) => sql`
  school_id = ${schoolId}::uuid AND area = ANY(${sql.param([...areas])}::text[])
  AND (before IS NOT NULL OR after IS NOT NULL)
  AND (${before ?? null}::timestamp IS NULL OR created_at < ${before ?? null}::timestamp)
  AND (${personIds === undefined} OR person_id = ANY(${sql.param([...(personIds ?? [])])}::uuid[]))`;

/**
 * What the history says of records that are gone goes with them. Who saw or changed them and when stays, since
 * that's what a history is for.
 */
export async function forgetWhatHistorySays({
  endedBefore,
  ...which
}: Which & {
  /** Only what's about a class whose year ended before it, whenever it was written. */
  endedBefore?: Date;
}): Promise<number> {
  return changeHistory(which, ({ db, heldIds }) =>
    db
      .execute<object>(sql`
      UPDATE school_history SET before = NULL, after = NULL
      WHERE ${isWhich(which)} AND ${isNobodyHeld(heldIds)}
        AND (${endedBefore ?? null}::date IS NULL OR COALESCE((
          SELECT school_years.ends_on FROM school_classes
          JOIN school_years ON school_years.id = school_classes.year_id
          WHERE school_classes.id = school_history.class_id
        ), created_at::date) < ${endedBefore ?? null}::date)`)
      .then(({ rowCount }) => rowCount ?? 0),
  );
}

/** What a family said, and how its adults are called and reached, wherever the rest of it stays. */
const OF_A_FAMILY = ["address", "name", "words"];

export async function forgetWhatFamiliesSaid(which: Which): Promise<number> {
  const keys = sql`${sql.param(OF_A_FAMILY)}::text[]`;

  return changeHistory(which, ({ db, heldIds }) =>
    db
      .execute<object>(sql`
      UPDATE school_history SET before = before - ${keys}, after = after - ${keys}
      WHERE ${isWhich(which)} AND ${isNobodyHeld(heldIds)} AND (before ?| ${keys} OR after ?| ${keys})`)
      .then(({ rowCount }) => rowCount ?? 0),
  );
}

/** Where the history says what a school has to prove about a student. */
const PROOF = ["attendance", "classes", "marks", "people", "results"] as const;
const NOT_PROOF = AREA_NAMES.filter((area) => PROOF.every((one) => one !== area));

/** The same for students and the adults who go with them, of whom nothing has to be proved. */
export async function forgetFamilyHistory({
  adultIds,
  areas = NOT_PROOF,
  ids,
  ...deleting
}: Deleting & {
  adultIds: readonly string[];
  /** What goes whole of the students'. All that isn't proof, when it isn't said. */
  areas?: readonly SchoolArea[];
  ids: readonly string[];
}): Promise<void> {
  await forgetWhatHistorySays({ areas: AREA_NAMES, personIds: adultIds, ...deleting });
  await forgetWhatHistorySays({ areas, personIds: ids, ...deleting });
  await forgetWhatFamiliesSaid({ areas: PROOF, personIds: ids, ...deleting });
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
