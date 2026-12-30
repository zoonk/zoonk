import { type Product, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { findWebsiteOf, listOwnWebsites } from "../../brands/websites/own-websites";
import { toNameKey, whereProductNamed } from "../../library/products/product-keys";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { archiveHandlers } from "./company-archive";
import { createHandler } from "./company-create";
import { firstLine, newProductWords, writeProductWords } from "./product-words";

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

  const other = await db.query.products.findFirst({
    where: { organizationId, ...whereProductNamed(key), ...(id && { id: { ne: id } }) },
  });

  if (!other) {
    return null;
  }

  return other.archivedAt
    ? `You archived a product called ${other.name}. Restore it instead of adding it again: { "model": "Product", "id": "${other.id}", "restore": true }.`
    : `You already have a product called ${other.name}.`;
}

/**
 * Where a product's address puts it: the connected website it's on, whose removal takes it along.
 * The address stays on the company's own websites, so nobody clicks through to another company's,
 * and research, which takes a product for the one a learner named when its site is that product's,
 * never mistakes it for another's.
 */
export async function findProductWebsite(
  db: TransactionClient,
  {
    current,
    organizationId,
    website,
  }: {
    /** Where the product is now. Research can have found it on a domain of its own. */
    current?: Pick<Product, "website" | "websiteDocumentId">;
    organizationId: string;
    website: string;
  },
): Promise<{ problem: string } | { websiteDocumentId: string | null }> {
  const { domain, websites } = await listOwnWebsites(organizationId, db);
  const found = findWebsiteOf({ domain, url: website, websites });

  const asked = toRegistrableDomain(website);
  const known = [domain, current ? toRegistrableDomain(current.website) : null];

  if (found) {
    return { websiteDocumentId: found.id };
  }

  // Elsewhere on its own domain it stays with the website that brought it, and leaves with it.
  if (asked !== null && known.includes(asked)) {
    return { websiteDocumentId: current?.websiteDocumentId ?? null };
  }

  const own = [...known, ...websites.map(({ url }) => new URL(url).hostname)].filter(Boolean);

  return {
    problem: `website must be a page on ${[...new Set(own)].join(" or ")}. Connect another website of yours first.`,
  };
}

/** The company's own link stays on the domain its page was claimed with. */
export async function companyWebsiteProblem(
  db: TransactionClient,
  { organizationId, website }: { organizationId: string; website: string },
): Promise<string | null> {
  const { domain } = foundRow(
    await db.query.organizations.findFirst({
      columns: { domain: true },
      where: { id: organizationId },
    }),
  );

  return domain !== null && toRegistrableDomain(website) === domain
    ? null
    : `website must be a page on ${domain ?? "your own domain"}.`;
}

/** One a connected website brought comes back only while that website is still the company's. */
async function lostItsWebsite(
  db: TransactionClient,
  { organizationId, websiteDocumentId }: Pick<Product, "organizationId" | "websiteDocumentId">,
): Promise<boolean> {
  if (!websiteDocumentId) {
    return false;
  }

  const { websites } = await listOwnWebsites(organizationId, db);
  return websites.every((website) => website.id !== websiteDocumentId);
}

export const productArchive = archiveHandlers({
  load: async (db, id) => {
    const product = await db.query.products.findFirst({ where: { id } });

    if (!product) {
      return;
    }

    const archived = product.archivedAt !== null;
    const isGone = archived && (await lostItsWebsite(db, product));

    return {
      archived,
      gone: isGone
        ? "The website it came from isn't connected anymore, or isn't shown to be yours."
        : undefined,
      state: {},
    };
  },
  model: "Product",
  restoring: { rules: "It goes back to its place, with its courses.", state: {} },
  rules: "It leaves the company's page, and Zoonk stops reading its site. Its courses stay.",
  state: z.object({}),
  table: "products",
  unit: (id) => ({ id, kind: "product" }),
  write: (tx, { archived, id }, { now }) =>
    tx
      .update(tables.products)
      .set({ archivedAt: archived ? now : null })
      .where(eq(tables.products.id, id))
      .returning()
      .then(foundRow),
});

const productFields = z
  .strictObject({
    customersKnow: customersKnowSchema.default(null),
    description: z.string().trim().min(1).max(MAX_DESCRIPTION).optional(),
    name: z.string().trim().min(1).max(PAGE_LIMITS.productName),
    website: webUrlSchema
      .optional()
      .meta({ description: "The product's own page. Your main website when left out" }),
    words: newProductWords.optional(),
  })
  .refine(({ description, words }) => description ?? firstLine(words), {
    error: "Say what it is, in description or in words",
  });

/** The address of a product nobody gave one: the website the company's page was made from. */
async function findMainWebsite(db: TransactionClient, organizationId: string): Promise<string> {
  const [{ websites }, { domain, website }] = await Promise.all([
    listOwnWebsites(organizationId, db),
    db.query.organizations
      .findFirst({ columns: { domain: true, website: true }, where: { id: organizationId } })
      .then(foundRow),
  ]);

  const main = websites.find(({ isMain }) => isMain)?.url ?? website;
  return main ?? `https://${domain ?? ""}/`;
}

export const productCreate = createHandler({
  example: {
    description: "Sends an invoice and reminds the customer.",
    name: "Papertrail Invoices",
    website: "https://papertrail.example/invoices",
  },
  fields: productFields,
  model: "Product",
  prepare: async (db, { fields, organizationId }) => {
    const problem = await productNameProblem(db, { name: fields.name, organizationId });

    if (problem) {
      return { problem };
    }

    const place =
      fields.website && (await findProductWebsite(db, { organizationId, website: fields.website }));

    return place && "problem" in place ? place : { row: fields };
  },
  row: productFields,
  rules:
    'create: { name, words, description?, website?, customersKnow? } adds a product, last on the page. words is what the page says of it, as in ProductWord: { "en": { "line": "Sends an invoice in a minute." } }. description, for our AI to know it by, is its line when left out.',
  table: "products",
  toFields: (row) => row,
  undo: productArchive.undoCreate,
  unit: (id) => ({ id, kind: "product" }),
  write: async (
    tx,
    { id, organizationId, row: { description, name, website: asked, words, ...row } },
    { fixId, now },
  ) => {
    const taken = await tx.query.products.findMany({
      columns: { slug: true },
      where: { organizationId },
    });

    const normalizedName = toNameKey(name);
    const website = asked ?? (await findMainWebsite(tx, organizationId));
    const place = await findProductWebsite(tx, { organizationId, website });

    await tx
      .insert(tables.products)
      .values({
        ...row,
        ...("problem" in place ? {} : place),
        description: description ?? firstLine(words) ?? name,
        generatedAt: now,
        id,
        model: "company",
        name,
        normalizedName,
        organizationId,
        promptVersion: "create",
        runId: fixId,
        slug: pickAvailableSlug({
          base: toSlug(name) || normalizedName,
          taken: taken.map((product) => product.slug),
        }),
        website,
      });

    await writeProductWords(tx, { now, productId: id, words: words ?? {} });
  },
});
