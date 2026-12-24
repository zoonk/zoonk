import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getRunAiUsage(runId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const usage = await prisma.aiCall.aggregate({
    _count: { id: true },
    _sum: { costUsd: true, inputTokens: true, outputTokens: true },
    where: { runId },
  });

  if (usage._count.id === 0) {
    return null;
  }

  return {
    costUsd: usage._sum.costUsd,
    inputTokens: usage._sum.inputTokens ?? 0,
    outputTokens: usage._sum.outputTokens ?? 0,
  };
}
