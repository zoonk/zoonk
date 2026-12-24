import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getRunAiUsage(runId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const usage = await prisma.orm.public.AiCall.where({ runId }).aggregate((aggregate) => ({
    calls: aggregate.count(),
    costUsd: aggregate.sum("costUsd"),
    inputTokens: aggregate.sum("inputTokens"),
    outputTokens: aggregate.sum("outputTokens"),
  }));

  if (usage.calls === 0) {
    return null;
  }

  return {
    costUsd: usage.costUsd,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  };
}
