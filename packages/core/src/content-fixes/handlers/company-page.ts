import { DbNull, type TransactionClient, sql } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { buildExplorerActivity } from "../../brands/pages/explorer-activity";
import { pageExplorerSchema } from "../../brands/pages/page-explorer-schema";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Json, toJson } from "../_utils/resolved-change";
import { idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";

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

async function pageProblem(
  db: TransactionClient,
  next: Record<string, Json>,
): Promise<string | null> {
  const { explorer, productLines } = z.object(pageFields).parse(next);
  const built = explorer && buildExplorerActivity(explorer);

  if (built && !built.ok) {
    return `explorer: ${built.problems.join(". ")}`;
  }

  const archived = await db.product.findFirst({
    where: {
      archivedAt: { not: null },
      id: { in: productLines.map(({ productId }) => productId) },
    },
  });

  return archived
    ? `productLines: ${archived.name} is archived. Restore it, or leave it out.`
    : null;
}

export const brandPageSet = sharedRowHandler({
  audience: "everyone",
  fields: pageFields,
  load: async (db, id) => {
    const page = await db.brandPage.findUnique({ where: { id } });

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
  validate: (_row, next, { db }) => pageProblem(db, next),
  write: (tx, id, values, { now }) => {
    const { explorer, ...data } = z.object(pageFields).partial().parse(values);

    return tx.brandPage.update({
      data: {
        ...data,
        editedAt: now,
        ...(explorer !== undefined && { explorer: explorer ?? DbNull }),
      },
      where: { id },
    });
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
  paysJobPrep: z
    .boolean()
    .meta({
      description:
        "true: anyone with an account can prepare for the company's jobs, on the company's bill. false: preparing takes the person's own subscription",
    }),
};

export const brandSiteSet = sharedRowHandler({
  audience: "company",
  fields: siteFields,
  load: async (db, id) => {
    const site = await db.brandSite.findUnique({ where: { id } });

    return (
      site && {
        row: { color: site.color, languages: site.languages, paysJobPrep: site.paysJobPrep },
        unit: { id: site.organizationId, kind: "organization" },
      }
    );
  },
  model: "BrandSite",
  rules:
    "The company's color, the languages its page is in, and whether it pays for people who prepare for its jobs.",
  table: sql`brand_sites`,
  validate: async (row, next, { db, id }) => {
    const languages = siteFields.languages.parse(next.languages);
    const [main] = z.array(z.string()).parse(row.languages);

    if (main !== undefined && languages[0] !== main) {
      return `languages keeps ${main} first: the page was made in it.`;
    }

    const written = await db.brandPage.findMany({
      select: { language: true },
      where: { language: { in: languages }, organization: { brandSite: { id } } },
    });

    const missing = languages.find((code) => !written.some((page) => page.language === code));

    return missing
      ? `The page isn't written in ${missing} yet. Add the language in the dashboard first.`
      : null;
  },
  write: (tx, id, values) =>
    tx.brandSite.update({ data: z.object(siteFields).partial().parse(values), where: { id } }),
});
