import { type TransactionClient, and, found, listOf, sql } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { buildExplorerActivity } from "../../brands/pages/explorer-activity";
import { pageExplorerSchema } from "../../brands/pages/page-explorer-schema";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Json, toJson } from "../_utils/resolved-change";
import { idSchema } from "./fix-handler";
import { changesField, sharedRowHandler } from "./shared-row";

const MAX_PRODUCTS = 50;

const line = z.string().trim().min(1).max(PAGE_LIMITS.line);

const productLinesSchema = z
  .array(z.strictObject({ line, productId: idSchema }))
  .max(MAX_PRODUCTS)
  .refine((lines) => new Set(lines.map(({ productId }) => productId)).size === lines.length, {
    error: "Each product has one line",
  });

const pageFields = {
  example: line.meta({
    description:
      'The gray words after the box\'s "I want to": the rest of that sentence, never the label',
  }),
  explorer: pageExplorerSchema.nullable(),
  productLines: productLinesSchema,
  question: z.string().trim().min(1).max(PAGE_LIMITS.question),
};

function findArchived(db: TransactionClient, lines: z.infer<typeof productLinesSchema>) {
  return db.orm.public.Product.where((row) =>
    and(row.archivedAt.isNotNull(), row.id.in(lines.map(({ productId }) => productId))),
  ).all();
}

function explorerProblem(value: Json): string | null {
  const explorer = pageFields.explorer.parse(value);
  const built = explorer && buildExplorerActivity(explorer);
  return built && !built.ok ? `explorer: ${built.problems.join(". ")}` : null;
}

/** An archived product's line stays, out of sight, for when it's restored. No new one is added. */
async function productLinesProblem(
  db: TransactionClient,
  { next, row }: { next: Json; row: Json },
): Promise<string | null> {
  const kept = new Set(productLinesSchema.parse(row).map(({ productId }) => productId));
  const archived = await findArchived(db, productLinesSchema.parse(next));
  const added = archived.find((product) => !kept.has(product.id));

  return added ? `productLines: ${added.name} is archived. Restore it, or leave it out.` : null;
}

/** A list written without an archived product, which no page shows, still keeps its line. */
async function keepArchivedLines(
  row: Record<string, Json>,
  values: Record<string, Json>,
  db: TransactionClient,
): Promise<Record<string, Json>> {
  if (values.productLines === undefined) {
    return values;
  }

  const lines = productLinesSchema.parse(values.productLines);
  const stored = productLinesSchema.parse(row.productLines);
  const archived = await findArchived(db, stored);
  const ids = new Set(archived.map((product) => product.id));

  const hidden = stored.filter(
    ({ productId }) => ids.has(productId) && !lines.some((entry) => entry.productId === productId),
  );

  return { ...values, productLines: [...lines, ...hidden] };
}

export const brandPageSet = sharedRowHandler({
  audience: "everyone",
  complete: keepArchivedLines,
  fields: pageFields,
  load: async (db, id) => {
    const page = await db.orm.public.BrandPage.where({ id }).first();

    return (
      page && {
        row: {
          example: page.example,
          explorer: toJson(page.explorer),
          productLines: toJson(page.productLines),
          question: page.question,
        },
        unit: { id, kind: "brandPage" },
      }
    );
  },
  model: "BrandPage",
  named: ({ productLines }) => productLines,
  rules:
    "One language's words on the company's page: the question it asks, the words that finish the box's “I want to”, the thing to play with, and each product's one line in the page's order. Send a whole field.",
  table: sql`brand_pages`,
  validate: async (row, next, { db }) =>
    (changesField({ next, row }, "explorer") ? explorerProblem(next.explorer ?? null) : null) ??
    (changesField({ next, row }, "productLines")
      ? await productLinesProblem(db, {
          next: next.productLines ?? [],
          row: row.productLines ?? [],
        })
      : null),
  write: (tx, id, values, { now }) => {
    const { explorer, ...data } = z.object(pageFields).partial().parse(values);

    return found(
      tx.orm.public.BrandPage.where({ id }).updateAll({
        ...data,
        editedAt: now,
        ...(explorer !== undefined && { explorer: explorer && toJson(explorer) }),
      }),
    );
  },
});

const siteFields = {
  color: z
    .string()
    .regex(/^#[\da-f]{6}$/u)
    .nullable()
    .meta({ description: "#rrggbb, lowercase" }),
  languages: z
    .array(z.enum(SUPPORTED_LOCALES))
    .min(1)
    .refine((languages) => new Set(languages).size === languages.length, {
      error: "Each language appears once",
    })
    .meta({ description: "The first is the main one" }),
};

export const brandSiteSet = sharedRowHandler({
  audience: "company",
  fields: siteFields,
  load: async (db, id) => {
    const site = await db.orm.public.BrandSite.where({ id }).first();

    return (
      site && {
        row: { color: site.color, languages: listOf(site.languages) },
        unit: { id: site.organizationId, kind: "organization" },
      }
    );
  },
  model: "BrandSite",
  rules: "The company's color and the languages its page is in.",
  table: sql`brand_sites`,
  validate: async (row, next, { db, id }) => {
    if (!changesField({ next, row }, "languages")) {
      return null;
    }

    const languages = siteFields.languages.parse(next.languages);
    const [main] = z.array(z.string()).parse(row.languages);

    if (main !== undefined && languages[0] !== main) {
      return `languages keeps ${main} first: the page was made in it.`;
    }

    const written = await db.orm.public.BrandPage.where((brandPage) =>
      and(
        brandPage.language.in(languages),
        brandPage.organization.some((organization) =>
          organization.brandSite.some((brandSite) => brandSite.id.eq(id)),
        ),
      ),
    )
      .select("language")
      .all();

    const missing = languages.find((code) => !written.some((page) => page.language === code));

    return missing
      ? `The page isn't written in ${missing} yet. Ask for it with prepare_page_language, or add it in the dashboard.`
      : null;
  },
  write: (tx, id, values) =>
    found(
      tx.orm.public.BrandSite.where({ id }).updateAll(z.object(siteFields).partial().parse(values)),
    ),
});
