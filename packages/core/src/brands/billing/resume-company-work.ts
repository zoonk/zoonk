import "server-only";
import { and, db, eq, matching, sql, tables } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";

/** Who owes the pictures and audio of the company's edits. */
async function listMediaOwners(organizationId: string): Promise<string[]> {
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

  return waiting.flatMap(({ proposerId }) => proposerId ?? []);
}

/** Who approved lessons to be written again that still wait. */
async function listRewriteOwners(organizationId: string): Promise<string[]> {
  const waiting = await db
    .selectDistinct({ userId: tables.followUps.userId })
    .from(tables.followUps)
    .innerJoin(
      tables.contentFixes,
      eq(tables.followUps.key, sql`${tables.contentFixes.batchId}::text`),
    )
    .where(
      and(
        eq(tables.followUps.kind, "rewriteLessons"),
        eq(tables.contentFixes.organizationId, organizationId),
      ),
    );

  return waiting.map(({ userId }) => userId);
}

/**
 * Once a company's bill has room again: starts the work its edits and its approved rewrites still
 * owe. Lessons flagged without an approval start with the daily sweep.
 */
export async function resumeCompanyWork(organizationId: string): Promise<void> {
  const owners = await Promise.all([
    listMediaOwners(organizationId),
    listRewriteOwners(organizationId),
  ]);

  await Promise.all([...new Set(owners.flat())].map((userId) => startFollowUps(userId)));
}
