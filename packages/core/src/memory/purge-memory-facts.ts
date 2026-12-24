import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const PURGE_AFTER_DAYS = 30;

export async function purgeMemoryFacts({ now = new Date() }: { now?: Date } = {}): Promise<{
  purged: number;
}> {
  const cutoff = new Date(now.getTime() - PURGE_AFTER_DAYS * MS_PER_DAY);

  const count = await prisma.orm.public.MemoryFact.where((row) =>
    or(
      and(row.deletedAt.lt(cutoff), row.status.in(["deleted", "superseded"])),
      row.expiresAt.lt(cutoff),
    ),
  ).deleteAndCount();

  return { purged: count };
}
