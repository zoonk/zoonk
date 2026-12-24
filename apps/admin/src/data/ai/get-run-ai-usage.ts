import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

export const getRunAiUsage = cacheAdminData(async (runId: string) => {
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
});
