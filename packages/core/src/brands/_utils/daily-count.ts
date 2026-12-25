import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/**
 * Counts one more of something this key may have only so many of in any 24 hours. False, and nothing
 * counted, once it has them, or `burst` of them within `burstMs`. The caller's transaction holds the
 * lock its other starts take, so two at once can't both be the last.
 */
export async function countOnceToday(
  tx: TransactionClient,
  { burst, key, limit }: { burst?: { limit: number; ms: number }; key: string; limit: number },
): Promise<boolean> {
  const now = Date.now();
  const where = { identifier: key } satisfies Filter<"verifications">;

  const [day, recent] = await Promise.all([
    tx.$count(
      tables.verifications,
      matching.verifications({ ...where, expiresAt: { gt: new Date(now) } }),
    ),
    burst
      ? tx.$count(
          tables.verifications,
          matching.verifications({
            ...where,
            expiresAt: { gt: new Date(now + MS_PER_DAY - burst.ms) },
          }),
        )
      : 0,
  ]);

  if (day >= limit || (burst && recent >= burst.limit)) {
    return false;
  }

  await tx
    .insert(tables.verifications)
    .values({ expiresAt: new Date(now + MS_PER_DAY), identifier: key, value: randomUUID() });

  return true;
}
