import { type ProductDescription } from "@zoonk/ai/tasks/brands/describe-product";
import { type TransactionClient, foundRow, sql, tables } from "@zoonk/db";

type Words = { about: string | null; language: string; line: string; productId: string };

/** What someone at the company wrote of a product stays, in each language on its own. */
export async function saveProductWords(
  tx: TransactionClient,
  words: readonly Words[],
): Promise<void> {
  if (words.length === 0) {
    return;
  }

  await tx
    .insert(tables.productWords)
    .values([...words])
    .onConflictDoUpdate({
      set: { about: sql`EXCLUDED.about`, line: sql`EXCLUDED.line` },
      setWhere: sql`${tables.productWords.editedAt} IS NULL`,
      target: [tables.productWords.productId, tables.productWords.language],
    });
}

type Use = { topicId: string | null; words: ProductDescription["uses"][number]["words"] };

/** A product that has uses keeps them: the company may have written its own meanwhile. */
export async function saveFirstUses(
  tx: TransactionClient,
  { productId, uses }: { productId: string; uses: readonly Use[] },
): Promise<void> {
  const written = await tx.query.productUses.findFirst({ where: { productId } });

  if (written || uses.length === 0) {
    return;
  }

  for (const [position, { topicId, words }] of uses.entries()) {
    const use = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await tx.insert(tables.productUses).values({ position, productId, topicId }).returning(),
    );

    // oxlint-disable-next-line no-await-in-loop -- Its words belong to the use above.
    await tx
      .insert(tables.productUseWords)
      .values(
        Object.entries(words).map(([language, said]) => ({ ...said, language, useId: use.id })),
      );
  }
}
