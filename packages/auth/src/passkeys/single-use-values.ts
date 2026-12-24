import { and, prisma } from "@zoonk/db";

/** Keeps `value` under `identifier` for `ttlMs`, replacing what was there. */
export async function storeSingleUseValue({
  identifier,
  ttlMs,
  value,
}: {
  identifier: string;
  ttlMs: number;
  value: string;
}) {
  await prisma.transaction(async (tx) => {
    await tx.orm.public.Verification.where({ identifier }).deleteAndCount();

    await tx.orm.public.Verification.create({
      expiresAt: new Date(Date.now() + ttlMs),
      identifier,
      value,
    });
  });
}

/** Takes the stored value so nothing else can use it; null when there's none or it expired. */
export async function takeSingleUseValue(identifier: string): Promise<string | null> {
  const stored = await prisma.orm.public.Verification.where((row) =>
    and(row.expiresAt.gt(new Date()), row.identifier.eq(identifier)),
  )
    .select("id", "value")
    .first();

  if (!stored) {
    return null;
  }

  const count = await prisma.orm.public.Verification.where({ id: stored.id }).deleteAndCount();
  return count === 1 ? stored.value : null;
}
