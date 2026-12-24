import { type TransactionClient, and, countRows, or } from "@zoonk/db";

/** What a screen or a question goes by, whichever row takes its place. */
export function toOriginId({ id, originId }: { id: string; originId: string | null }): string {
  return originId ?? id;
}

/** Whether a skill's practice asks a question that goes by this name, so a second never joins it. */
export async function isAskedAs(
  db: TransactionClient,
  { originId, skillId }: { originId: string; skillId: string },
): Promise<boolean> {
  const asked = await countRows(
    db.orm.public.Item.where((row) =>
      and(
        or(and(row.id.eq(originId), row.originId.isNull()), row.originId.eq(originId)),
        row.retiredAt.isNull(),
        row.skillId.eq(skillId),
      ),
    ),
  );

  return asked > 0;
}
