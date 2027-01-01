import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";

/**
 * Once a company's bill has room again: starts the work its edits still owe. Its flagged lessons
 * start with the daily sweep, and its approved rewrites with the hourly run (`listRewritesToStart`).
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
