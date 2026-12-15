import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";

/** The function can run for 800 seconds. Only unfinished attempts use their run id as the row id,
 * so the sweep leaves historical calls whose outcome was never recorded alone. */
export function failAbandonedCalls(): Promise<number> {
  const cutoff = new Date(Date.now() - MS_PER_HOUR);

  return prisma.$executeRaw`
    UPDATE ai_calls SET failed = true
    WHERE failed IS NULL AND created_at < ${cutoff} AND id::text = run_id
  `;
}
