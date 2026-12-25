import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";

/**
 * Once a company's bill has room again: starts the work its edits still owe. Its lessons that wait
 * to be rewritten start with the daily sweep.
 */
export async function resumeCompanyWork(organizationId: string): Promise<void> {
  const waiting = await db
    .selectDistinct({ proposerId: tables.contentFixes.proposerId })
    .from(tables.contentFixes)
    .where(
      matching.contentFixes({
        mediaOwedAt: { isNotNull: true },
        organizationId,
        proposerId: { isNotNull: true },
        status: "proposed",
      }),
    );

  await Promise.all(
    waiting.flatMap(({ proposerId }) => (proposerId ? [startFollowUps(proposerId)] : [])),
  );
}
