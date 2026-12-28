import { type TransactionClient, sql, tables } from "@zoonk/db";

export type ProductLine = { line: string; productId: string };

/** What the page says of each product in one language. The company's own words stay. */
export async function writeProductLines(
  tx: TransactionClient,
  { language, lines }: { language: string; lines: readonly ProductLine[] },
): Promise<void> {
  if (lines.length === 0) {
    return;
  }

  await tx
    .insert(tables.productWords)
    .values(lines.map(({ line, productId }) => ({ language, line, productId })))
    .onConflictDoUpdate({
      set: { line: sql`EXCLUDED.line` },
      setWhere: sql`${tables.productWords.editedAt} IS NULL`,
      target: [tables.productWords.productId, tables.productWords.language],
    });
}
