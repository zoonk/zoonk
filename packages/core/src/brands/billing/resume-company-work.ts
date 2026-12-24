import "server-only";
import { and, prisma } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";

/**
 * Once a company's bill has room again: starts the work its edits still owe. Its lessons that wait
 * to be rewritten start with the daily sweep.
 */
export async function resumeCompanyWork(organizationId: string): Promise<void> {
  const waiting = await prisma.orm.public.ContentFix.where({ organizationId, status: "proposed" })
    .where((fix) => and(fix.mediaOwedAt.isNotNull(), fix.proposerId.isNotNull()))
    .select("proposerId")
    .distinct("proposerId")
    .all();

  await Promise.all(
    waiting.flatMap(({ proposerId }) => (proposerId ? [startFollowUps(proposerId)] : [])),
  );
}
