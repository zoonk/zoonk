import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { productSaidSchema, writeProductWords } from "./product-words";
import { sharedRowHandler } from "./shared-row";

/** A product's words by the product, since they have no id of their own. */
export const productWordSet = sharedRowHandler({
  audience: "everyone",
  fields: Object.fromEntries(
    SUPPORTED_LOCALES.map((language) => [language, productSaidSchema.nullable()]),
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
  write: (tx, productId, values, { now }) =>
    writeProductWords(tx, { now, productId, words: values }),
});
