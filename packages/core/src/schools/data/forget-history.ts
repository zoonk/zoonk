import "server-only";
import { type SchoolArea } from "../access/areas";
import { deleteAsOwner } from "./as-owner";

/**
 * What the history says of records that are gone goes with them. Who saw or changed them and when stays, since
 * that's what a history is for.
 */
export async function forgetWhatHistorySays({
  areas,
  before,
  heldIds = [],
  personIds,
  schoolId,
}: {
  areas: readonly SchoolArea[];
  /** Only what was written before it. */
  before?: Date;
  heldIds?: readonly string[];
  /** Whose, or nobody's in particular for everything of those areas. */
  personIds?: readonly string[];
  schoolId: string;
}): Promise<number> {
  return deleteAsOwner(
    (db) => db.$executeRaw`
      UPDATE school_history SET before = NULL, after = NULL
      WHERE school_id = ${schoolId}::uuid AND area = ANY(${[...areas]}::text[])
        AND (before IS NOT NULL OR after IS NOT NULL)
        AND (${before ?? null}::timestamp IS NULL OR created_at < ${before ?? null}::timestamp)
        AND (${personIds === undefined} OR person_id = ANY(${[...(personIds ?? [])]}::uuid[]))
        AND NOT (COALESCE(person_id = ANY(${[...heldIds]}::uuid[]), false))`,
  );
}

/** The rows themselves, once the place's time for them is over. */
export async function forgetOldHistory({
  before,
  heldIds,
  schoolId,
}: {
  before: Date;
  heldIds: readonly string[];
  schoolId: string;
}): Promise<number> {
  return deleteAsOwner(
    (db) => db.$executeRaw`
      DELETE FROM school_history
      WHERE school_id = ${schoolId}::uuid AND created_at < ${before}::timestamp
        AND NOT COALESCE(person_id = ANY(${[...heldIds]}::uuid[]), false)
        AND NOT COALESCE(actor_id = ANY(${[...heldIds]}::uuid[]), false)`,
  );
}
