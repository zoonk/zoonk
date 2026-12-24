import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { reportFailure } from "@zoonk/utils/logger";

/** The function can run for 800 seconds. Only unfinished attempts use their run id as the row id,
 * so the sweep leaves historical calls whose outcome was never recorded alone. */
export async function failAbandonedCalls(): Promise<number> {
  const cutoff = new Date(Date.now() - MS_PER_HOUR);

  const failed = await queryRows(
    sql`
    UPDATE ai_calls SET failed = true
    WHERE failed IS NULL AND created_at < ${cutoff} AND id::text = run_id
    RETURNING payer_organization_id IS NOT NULL AS paid
  `,
    { paid: "pg/bool@1" },
  );

  const lost = failed.filter(({ paid }) => paid).length;

  if (lost > 0) {
    reportFailure("Calls for a company ended with no record, so nobody was charged", {
      details: { lost },
    });
  }

  return failed.length;
}
