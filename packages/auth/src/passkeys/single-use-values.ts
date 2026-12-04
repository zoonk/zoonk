import { prisma } from "@zoonk/db";

/** Keeps `value` under `identifier` for `ttlMs`, replacing what was there. */
export function storeSingleUseValue({
  identifier,
  ttlMs,
  value,
}: {
  identifier: string;
  ttlMs: number;
  value: string;
}) {
  return prisma.$transaction([
    prisma.verification.deleteMany({ where: { identifier } }),
    prisma.verification.create({
      data: { expiresAt: new Date(Date.now() + ttlMs), identifier, value },
    }),
  ]);
}

/** Takes the stored value so nothing else can use it; null when there's none or it expired. */
export async function takeSingleUseValue(identifier: string): Promise<string | null> {
  const stored = await prisma.verification.findFirst({
    select: { id: true, value: true },
    where: { expiresAt: { gt: new Date() }, identifier },
  });

  if (!stored) {
    return null;
  }

  const { count } = await prisma.verification.deleteMany({ where: { id: stored.id } });
  return count === 1 ? stored.value : null;
}
