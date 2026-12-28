import { type TransactionClient, eq, foundRow, matching, max, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Json } from "../_utils/resolved-change";
import { createHandler } from "./company-create";
import { idSchema } from "./fix-handler";
import { pageRowRemoval } from "./page-row-removal";
import { changesField, sharedRowHandler } from "./shared-row";

const line = z.string().trim().min(1).max(PAGE_LIMITS.line);
const about = z.string().trim().min(1).max(PAGE_LIMITS.about);
const languages = z.enum(SUPPORTED_LOCALES);

const saidSchema = z.strictObject({ about: about.nullable(), line });
/** What someone leaves out of a language stays as it is. */
const wordsSchema = saidSchema.partial();

const byLanguage = <Schema extends z.ZodType>(schema: Schema) =>
  Object.fromEntries(SUPPORTED_LOCALES.map((language) => [language, schema]));

function mergeLanguages(row: Record<string, Json>, values: Record<string, Json>) {
  return Object.fromEntries(
    Object.entries(values).map(([field, value]) => {
      const had = row[field];
      const isPart = languages.safeParse(field).success && value !== null;
      const kept = isPart && typeof had === "object" && !Array.isArray(had) ? had : null;
      return [field, isPart && typeof value === "object" ? { ...kept, ...value } : value];
    }),
  );
}

/** A language is said whole once: a product with no line there yet needs one. */
function languageProblem(
  schema: z.ZodType,
  { next, row }: { next: Record<string, Json>; row: Record<string, Json> },
): string | null {
  const wrong = Object.keys(next).find(
    (field) =>
      languages.safeParse(field).success &&
      next[field] !== null &&
      changesField({ next, row }, field) &&
      !schema.safeParse(next[field]).success,
  );

  return wrong ? `${wrong} isn't written yet, so it needs all its words.` : null;
}

/** A product's words by the product, since they have no id of their own. */
export const productWordSet = sharedRowHandler({
  audience: "everyone",
  complete: (row, values) =>
    Promise.resolve(
      mergeLanguages(
        row,
        // Nothing said about it stays told, as every language it's written in is.
        Object.fromEntries(
          Object.entries(values).map(([field, value]) => [
            field,
            value !== null && !row[field] && typeof value === "object"
              ? { about: null, ...value }
              : value,
          ]),
        ),
      ),
    ),
  fields: byLanguage(wordsSchema.nullable()),
  load: async (db, id) => {
    const product = await db.query.products.findFirst({
      columns: { archivedAt: true },
      where: { id },
      with: { words: { orderBy: { language: "asc" } } },
    });

    return (
      product && {
        problem: product.archivedAt ? "This product is archived. Restore it first." : undefined,
        row: Object.fromEntries(
          product.words.map((said) => [said.language, { about: said.about, line: said.line }]),
        ),
        unit: { id, kind: "product" },
      }
    );
  },
  model: "ProductWord",
  rules:
    'What the page says of a product, by the product\'s id and by language: { "en": { "line": "Sends an invoice in a minute.", "about": "…" } }. line is one sentence under its name; about is a short text on its own page, or null. A part you leave out stays. null takes a language\'s words off.',
  table: "products",
  validate: (row, next) => languageProblem(saidSchema, { next, row }),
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

const useSchema = z.strictObject({
  line: line.nullable().default(null),
  title: z.string().trim().min(1).max(PAGE_LIMITS.label),
});

const useWordsSchema = z.partialRecord(languages, useSchema);

async function saveUseWords(
  tx: TransactionClient,
  { useId, words }: { useId: string; words: Record<string, Json> },
): Promise<void> {
  const rows = Object.entries(words).flatMap(([language, said]) =>
    said === null ? [] : [{ ...useSchema.parse(said), language, useId }],
  );

  if (rows.length > 0) {
    await tx.insert(tables.productUseWords).values(rows);
  }
}

const readUseWords = (
  words: readonly { language: string; line: string | null; title: string }[],
): Record<string, Json> =>
  Object.fromEntries(words.map((said) => [said.language, { line: said.line, title: said.title }]));

/** A use is taught by the courses on one of its own page's topics. */
async function topicProblem(
  db: TransactionClient,
  { productId, topicId }: { productId: string; topicId: string | null },
): Promise<string | null> {
  if (!topicId) {
    return null;
  }

  const topic = await db.query.brandTopics.findFirst({
    where: { id: topicId, organization: { products: { id: productId } } },
  });

  return topic ? null : `No BrandTopic with id ${topicId}.`;
}

function findUse(db: TransactionClient, id: string) {
  return db.query.productUses.findFirst({
    where: { id },
    with: { words: { orderBy: { language: "asc" } } },
  });
}

const topicId = idSchema
  .nullable()
  .meta({ description: "The BrandTopic whose courses about this product teach it. null for none" });

export const productUseSet = sharedRowHandler({
  audience: "company",
  complete: (row, values) => Promise.resolve(mergeLanguages(row, values)),
  fields: { ...byLanguage(useSchema.partial().nullable()), topicId },
  load: async (db, id) => {
    const use = await findUse(db, id);

    return (
      use && {
        row: { ...readUseWords(use.words), topicId: use.topicId },
        unit: { id: use.productId, kind: "product" },
      }
    );
  },
  model: "ProductUse",
  named: (values) => values.topicId,
  rules:
    'Something people do with a product, by language: { "en": { "title": "Get paid on time", "line": "It reminds your customer." }, "topicId": "…" }. title says it as a customer would, starting with a verb; line is one sentence, or null.',
  table: "product_uses",
  validate: async (row, next, { db, id }) => {
    const { productId } = foundRow(await findUse(db, id));
    const picked = topicId.parse(next.topicId ?? null);

    return (
      languageProblem(useSchema, { next, row }) ??
      (changesField({ next, row }, "topicId")
        ? topicProblem(db, { productId, topicId: picked })
        : null)
    );
  },
  write: async (tx, id, { topicId: picked, ...words }) => {
    if (picked !== undefined) {
      foundRow(
        await tx
          .update(tables.productUses)
          .set({ topicId: topicId.parse(picked) })
          .where(eq(tables.productUses.id, id))
          .returning({ id: tables.productUses.id }),
      );
    }

    await tx
      .delete(tables.productUseWords)
      .where(matching.productUseWords({ language: { in: Object.keys(words) }, useId: id }));

    await saveUseWords(tx, { useId: id, words });
  },
});

export const productUseRemoval = pageRowRemoval({
  load: async (db, id) => {
    const use = await findUse(db, id);

    return (
      use && {
        fields: readUseWords(use.words),
        state: { position: use.position, productId: use.productId, topicId: use.topicId },
        unit: { id: use.productId, kind: "product" },
      }
    );
  },
  model: "ProductUse",
  putBack: async (tx, { fields, id, state: { topicId: had, ...state } }) => {
    const topic = had && (await tx.query.brandTopics.findFirst({ where: { id: had } }));
    await tx.insert(tables.productUses).values({ ...state, id, topicId: topic ? topic.id : null });
    await saveUseWords(tx, { useId: id, words: fields });
  },
  remove: async (tx, id) => {
    foundRow(
      await tx
        .delete(tables.productUses)
        .where(eq(tables.productUses.id, id))
        .returning({ id: tables.productUses.id }),
    );
  },
  rules: "It leaves the product's page. The courses that teach it stay.",
  state: z.object({ position: z.int(), productId: idSchema, topicId: idSchema.nullable() }),
  table: "product_uses",
});

const newUseFields = z.strictObject({
  productId: idSchema,
  topicId: topicId.default(null),
  words: useWordsSchema.refine((words) => Object.keys(words).length > 0, {
    error: "Say it in one language at least",
  }),
});

export const productUseCreate = createHandler({
  fields: newUseFields,
  model: "ProductUse",
  prepare: async (db, { fields }) => {
    const problem = await topicProblem(db, fields);
    return problem ? { problem } : { row: fields };
  },
  row: newUseFields,
  rules:
    'create: { productId, words, topicId? } adds something people do with a product, last on its page, such as { "en": { "title": "Get paid on time", "line": null } }.',
  table: "product_uses",
  toFields: (row) => row,
  undo: productUseRemoval.undoCreate,
  unit: (_id, { productId }) => ({ id: productId, kind: "product" }),
  write: async (tx, { id, row: { productId, topicId: picked, words } }) => {
    const [last] = await tx
      .select({ position: max(tables.productUses.position) })
      .from(tables.productUses)
      .where(eq(tables.productUses.productId, productId));

    await tx
      .insert(tables.productUses)
      .values({ id, position: (last?.position ?? -1) + 1, productId, topicId: picked });

    await saveUseWords(tx, { useId: id, words });
  },
});
