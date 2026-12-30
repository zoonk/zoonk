import { matching, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { sharedRowHandler } from "./shared-row";

const saidSchema = z.strictObject({ line: z.string().trim().min(1).max(PAGE_LIMITS.line) });

/** A product's words by the product, since they have no id of their own. */
export const productWordSet = sharedRowHandler({
  audience: "everyone",
  fields: Object.fromEntries(
    SUPPORTED_LOCALES.map((language) => [language, saidSchema.nullable()]),
  ),
  load: async (db, id) => {
    const product = await db.query.products.findFirst({
      columns: { archivedAt: true },
      where: { id },
      with: { words: { orderBy: { language: "asc" } } },
    });

    return (
      product && {
        problem: product.archivedAt ? "This product is archived. Restore it first." : undefined,
        row: Object.fromEntries(product.words.map(({ language, line }) => [language, { line }])),
        unit: { id, kind: "product" },
      }
    );
  },
  model: "ProductWord",
  rules:
    'What the page says of a product, by the product\'s id and by language: { "en": { "line": "Sends an invoice in a minute." } }. line is one sentence under its name. null takes a language\'s words off.',
  table: "products",
  write: async (tx, productId, values, { now }) => {
    for (const [language, value] of Object.entries(values)) {
      if (value === null) {
        // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
        await tx.delete(tables.productWords).where(matching.productWords({ language, productId }));
      } else {
        const words = { ...saidSchema.parse(value), editedAt: now };

        // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
        await tx
          .insert(tables.productWords)
          .values({ ...words, language, productId })
          .onConflictDoUpdate({
            set: words,
            target: [tables.productWords.productId, tables.productWords.language],
          });
      }
    }
  },
});
