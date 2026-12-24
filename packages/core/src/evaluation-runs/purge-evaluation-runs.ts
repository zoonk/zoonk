import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const EVALUATION_RUN_RETENTION_DAYS = 30;

export async function purgeEvaluationRuns(): Promise<{ purged: number }> {
  const cutoff = new Date(Date.now() - EVALUATION_RUN_RETENTION_DAYS * MS_PER_DAY);

  const count = await prisma.orm.public.EvaluationRun.where((row) =>
    row.createdAt.lt(cutoff),
  ).deleteAndCount();

  return { purged: count };
}
