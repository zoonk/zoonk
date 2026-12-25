import { db, eq, foundRow, tables } from "@zoonk/db";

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
  return db.transaction(
    async (tx) =>
      [
        await tx
          .delete(tables.verifications)
          .where(eq(tables.verifications.identifier, identifier)),
        await tx
          .insert(tables.verifications)
          .values({ expiresAt: new Date(Date.now() + ttlMs), identifier, value })
          .returning()
          .then(foundRow),
      ] as const,
  );
}

/** Takes the stored value so nothing else can use it; null when there's none or it expired. */
export async function takeSingleUseValue(identifier: string): Promise<string | null> {
  const stored = await db.query.verifications.findFirst({
    columns: { id: true, value: true },
    where: { expiresAt: { gt: new Date() }, identifier },
  });

  if (!stored) {
    return null;
  }

  const count =
    (await db.delete(tables.verifications).where(eq(tables.verifications.id, stored.id)))
      .rowCount ?? 0;

  return count === 1 ? stored.value : null;
}
