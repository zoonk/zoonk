import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type ReusePolicy } from "./source-contract";

export async function recordReusePolicy({
  policy,
  sourceId,
}: {
  policy: ReusePolicy;
  sourceId: string;
}): Promise<boolean> {
  const source = await db.query.sources.findFirst({
    columns: { reusePolicy: true, url: true },
    where: { id: sourceId },
  });

  if (!source || source.reusePolicy !== null) {
    return false;
  }

  foundRow(
    await db
      .update(tables.sources)
      .set({ reusePolicy: { ...policy, termsUrl: policy.termsUrl ?? source.url } })
      .where(eq(tables.sources.id, sourceId))
      .returning({ id: tables.sources.id }),
  );

  return true;
}
