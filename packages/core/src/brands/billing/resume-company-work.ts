import "server-only";
import { prisma } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";

/**
 * Once a company's bill has room again: starts the work its edits still owe. Its lessons that wait
 * to be rewritten start with the daily sweep.
 */
export async function resumeCompanyWork(organizationId: string): Promise<void> {
  const waiting = await prisma.contentFix.findMany({
    distinct: ["proposerId"],
    select: { proposerId: true },
    where: {
      mediaOwedAt: { not: null },
      organizationId,
      proposerId: { not: null },
      status: "proposed",
    },
  });

  await Promise.all(
    waiting.flatMap(({ proposerId }) => (proposerId ? [startFollowUps(proposerId)] : [])),
  );
}
