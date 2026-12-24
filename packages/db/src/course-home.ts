import { type TransactionClient, queryRows, sql } from "./index";

const COURSE_LOCK_NAMESPACE = 51_882;

export async function lockCourseHome({
  homeId,
  transaction,
}: {
  homeId: string;
  transaction: TransactionClient;
}): Promise<void> {
  await queryRows(
    sql`SELECT pg_advisory_xact_lock(${COURSE_LOCK_NAMESPACE}::int, hashtext(${homeId}))::text`,
    {},
    transaction,
  );
}
