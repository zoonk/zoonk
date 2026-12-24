import { type TransactionClient, found, sql } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { whereProductNamed } from "../../library/products/named-product";
import { toNameKey } from "../../library/products/product-keys";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { archiveHandlers } from "./company-archive";
import { createHandler } from "./company-create";

const MAX_NAME = 120;
const MAX_DESCRIPTION = 600;
const MAX_ALREADY_KNOW = 600;

/** What the people a company's lessons are for already have. */
export const alreadyKnowSchema = z.string().trim().min(1).max(MAX_ALREADY_KNOW).nullable();

export const customersKnowSchema = alreadyKnowSchema.meta({
  description:
    "In English: what someone who uses it already has and can do, which new lessons start from. null when it asks nothing of them. Lessons already written stay as they are",
});

/** A company's products answer to different names, so research and people always mean one of them. */
export async function productNameProblem(
  db: TransactionClient,
  { id, name, organizationId }: { id?: string; name: string; organizationId: string },
): Promise<string | null> {
  const key = toNameKey(name);

  if (!key) {
    return "name needs a letter or a number.";
  }

  const other = await db.orm.public.Product.where(whereProductNamed(key))
    .where({ organizationId })
    .with((products) => id && products.where((row) => row.id.neq(id)))
    .first();

  if (!other) {
    return null;
  }

  return other.archivedAt
    ? `You archived a product called ${other.name}. Undo that instead of adding it again.`
    : `You already have a product called ${other.name}.`;
}

/**
 * A company's addresses stay on the domain it proved is its own, so nobody clicks through to another
 * company's site, and research, which takes a product for the one a learner named when its site is
 * that product's, never mistakes it for another's. `current` is where research found it.
 */
export async function companyWebsiteProblem(
  db: TransactionClient,
  {
    current,
    organizationId,
    website,
  }: { current?: string; organizationId: string; website: string },
): Promise<string | null> {
  const { domain } = await db.orm.public.Organization.where({ id: organizationId })
    .select("domain")
    .firstOrThrow();

  const own = [domain, current && toRegistrableDomain(current)].filter(Boolean);
  const asked = toRegistrableDomain(website);

  return asked && own.includes(asked) ? null : `website must be a page on ${own.join(" or ")}.`;
}

export const productArchive = archiveHandlers({
  load: async (db, id) => {
    const product = await db.orm.public.Product.where({ id }).first();
    return product && { archived: product.archivedAt !== null, state: {} };
  },
  model: "Product",
  rules: "It leaves the company's page, and Zoonk stops reading its site. Its courses stay.",
  state: z.object({}),
  table: sql`products`,
  unit: (id) => ({ id, kind: "product" }),
  write: (tx, { archived, id }, { now }) =>
    found(tx.orm.public.Product.where({ id }).updateAll({ archivedAt: archived ? now : null })),
});

const productFields = z.strictObject({
  customersKnow: customersKnowSchema.default(null),
  description: z.string().trim().min(1).max(MAX_DESCRIPTION),
  name: z.string().trim().min(1).max(MAX_NAME),
  website: webUrlSchema.meta({ description: "The product's own page" }),
});

export const productCreate = createHandler({
  example: {
    description: "Sends an invoice and reminds the customer.",
    name: "Papertrail Invoices",
    website: "https://papertrail.example/invoices",
  },
  fields: productFields,
  model: "Product",
  prepare: async (db, { fields, organizationId }) => {
    const problem =
      (await productNameProblem(db, { name: fields.name, organizationId })) ??
      (await companyWebsiteProblem(db, { organizationId, website: fields.website }));

    return problem ? { problem } : { row: fields };
  },
  row: productFields,
  rules: "create: { name, description, website, customersKnow? } adds a product.",
  table: sql`products`,
  toFields: (row) => row,
  undo: productArchive.undoCreate,
  unit: (id) => ({ id, kind: "product" }),
  write: async (tx, { id, organizationId, row }, { fixId, now }) => {
    const taken = await tx.orm.public.Product.where({ organizationId }).select("slug").all();

    const normalizedName = toNameKey(row.name);

    await tx.orm.public.Product.create({
      ...row,
      generatedAt: now,
      id,
      model: "company",
      normalizedName,
      organizationId,
      promptVersion: "create",
      runId: fixId,
      slug: pickAvailableSlug({
        base: toSlug(row.name) || normalizedName,
        taken: taken.map((product) => product.slug),
      }),
    });
  },
});
