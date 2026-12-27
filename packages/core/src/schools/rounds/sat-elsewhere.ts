import { type SQL, type SQLWrapper, sql } from "@zoonk/db";

/** Whether somebody sat another class's copy of the same test, which is asked once wherever they are since. */
export function satElsewhere({
  asked: { id, roundTestId },
  personId,
}: {
  asked: { id: SQLWrapper; roundTestId: SQLWrapper };
  personId: SQLWrapper | string;
}): SQL {
  return sql`EXISTS (
    SELECT 1 FROM works sat JOIN assignments copy ON copy.id = sat.assignment_id
    WHERE sat.person_id = ${personId}::uuid AND copy.round_test_id = ${roundTestId} AND copy.id <> ${id})`;
}
