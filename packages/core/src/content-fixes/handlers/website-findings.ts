import { DbNull, type TransactionClient, sql } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { z } from "zod";
import { oweAcademy } from "../../brands/academy/owe-academy";
import { getProductLines } from "../../brands/directory/_utils/page-line";
import {
  type FoundProduct,
  readFindings,
  websiteFindingsSchema,
} from "../../brands/websites/findings";
import { listOwnWebsites } from "../../brands/websites/own-websites";
import { toNameKey } from "../../library/products/product-keys";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { productNameProblem } from "./company-products";
import { type FixContext, defineFixHandler, idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";

const MODEL = "BrandDocument";

const takenSchema = z.object({
  /** What waited, whole, so an undo leaves it waiting again. */
  findings: websiteFindingsSchema,
  id: idSchema,
  model: z.literal(MODEL),
  organizationId: idSchema,
  products: z.array(z.object({ id: idSchema, key: z.string() })).min(1),
});

type Taken = z.infer<typeof takenSchema>;

function listTaken({ findings, products }: Taken): (FoundProduct & { id: string })[] {
  return products.flatMap(({ id, key }) => {
    const found = findings.products.find((product) => product.key === key);
    return found ? [{ ...found, id }] : [];
  });
}

/** Second in the page's order: the first stays what the company leads with, and a visitor sees it. */
async function writeLines(
  tx: TransactionClient,
  {
    organizationId,
    products,
    without,
  }: { organizationId: string; products: ReturnType<typeof listTaken>; without: readonly string[] },
): Promise<void> {
  const pages = await tx.brandPage.findMany({ where: { organizationId } });

  await Promise.all(
    pages.map((page) => {
      const [first, ...rest] = getProductLines(page).filter(
        ({ productId }) => !without.includes(productId),
      );

      const added = products.flatMap(({ id, lines }) => {
        const line = lines[page.language];
        return line ? [{ line, productId: id }] : [];
      });

      return tx.brandPage.update({
        data: { productLines: [...(first ? [first] : []), ...added, ...rest] },
        where: { id: page.id },
      });
    }),
  );
}

/** One that left the page comes back as it was, with its courses. */
async function addProducts(
  tx: TransactionClient,
  taken: Taken,
  { fixId, now }: FixContext,
): Promise<void> {
  const { id: websiteDocumentId, organizationId } = taken;

  const rows = await tx.product.findMany({
    select: { id: true, slug: true },
    where: { organizationId },
  });

  const slugs = rows.map(({ slug }) => slug);
  const known = new Set(rows.map(({ id }) => id));
  const products = listTaken(taken);

  await tx.product.updateMany({
    data: { archivedAt: null, websiteDocumentId },
    where: { id: { in: products.flatMap(({ id }) => (known.has(id) ? [id] : [])) } },
  });

  const added = products.filter(({ id }) => !known.has(id));

  const data = added.map(({ customersKnow, id, lines, name, sourceId, website }) => {
    const normalizedName = toNameKey(name);
    const slug = pickAvailableSlug({ base: toSlug(name) || normalizedName, taken: slugs });
    slugs.push(slug);

    return {
      customersKnow,
      description: lines.en ?? Object.values(lines)[0] ?? name,
      generatedAt: now,
      id,
      model: "website",
      name,
      normalizedName,
      organizationId,
      promptVersion: taken.findings.revision,
      runId: fixId,
      slug,
      website,
      websiteDocumentId,
      websiteSourceId: sourceId,
    };
  });

  await tx.product.createMany({ data });
}

function findingsTargets({ id, products }: Taken) {
  return [
    { id, model: MODEL, part: "findings" },
    ...products.map((product) => ({ id: product.id, model: "Product", part: "archived" })),
  ];
}

async function resolveTaking(
  db: TransactionClient,
  { id, products, revision }: { id: string; products: Taken["products"]; revision: string },
): Promise<Resolution<Taken & { op: "takeFindings" }>> {
  const document = await db.brandDocument.findUnique({ where: { id } });
  const findings = readFindings(document?.findings);

  if (!document || !findings || findings.revision !== revision) {
    return refuse("revision: this website was read again since. Read what it has now.");
  }

  const { organizationId } = document;
  const { websites } = await listOwnWebsites(organizationId, db);

  if (!websites.some((website) => website.id === id)) {
    return refuse("Show that this website is yours first.");
  }

  const stored = {
    findings,
    id,
    model: MODEL,
    op: "takeFindings",
    organizationId,
    products,
  } as const;

  const taken = listTaken(stored);

  if (taken.length !== products.length) {
    return refuse("products: name them by the keys this website's findings have.");
  }

  const problems = await Promise.all(
    taken.map((product) =>
      productNameProblem(db, { id: product.id, name: product.name, organizationId }),
    ),
  );

  const pages = await db.brandPage.findMany({ where: { organizationId } });

  const isTranslated = pages.every(({ language }) =>
    taken.every(({ lines }) => lines[language] !== undefined),
  );

  const problem =
    problems.find((found) => found !== null) ??
    (isTranslated ? null : "What was found isn't written in every language of the page yet.");

  return problem
    ? refuse(problem)
    : { effects: [], ok: true, stored, unit: { id, kind: "brandDocument" } };
}

type Picked = { id: string | null; key: string };

/** The id each gets, chosen with the proposal, or its own when it was on the page before. */
async function nameProducts(
  db: TransactionClient,
  { id: documentId, products }: { id: string; products: Picked[] },
): Promise<Taken["products"]> {
  const unnamed = products.filter(({ id }) => id === null);

  if (unnamed.length === 0) {
    return products.flatMap(({ id, key }) => (id ? [{ id, key }] : []));
  }

  const document = await db.brandDocument.findUnique({ where: { id: documentId } });
  const found = readFindings(document?.findings)?.products ?? [];

  const former = await db.product.findMany({
    select: { id: true, normalizedName: true },
    where: {
      archivedAt: { not: null },
      normalizedName: { in: found.map(({ name }) => toNameKey(name)) },
      organizationId: document?.organizationId,
    },
  });

  const formerIds = new Map(former.map((product) => [product.normalizedName, product.id]));
  const names = new Map(found.map(({ key, name }) => [key, toNameKey(name)]));
  const newIds = await newRowIds(db, products.length);

  return products.flatMap(({ id, key }, index) => {
    const chosen = id ?? formerIds.get(names.get(key) ?? "") ?? newIds[index];
    return chosen ? [{ id: chosen, key }] : [];
  });
}

const takingSchema = z
  .strictObject({
    id: idSchema,
    model: z.literal(MODEL),
    takeFindings: z.strictObject({ products: z.array(z.string()).min(1), revision: z.string() }),
  })
  .transform(({ id, takeFindings: { products, revision } }) => ({
    id: idSchema.parse(id),
    products: [...new Set(products)].map((key): Picked => ({ id: null, key })),
    revision,
  }));

/** Adds what a website's reading found to the company's page: all that was picked, or nothing. */
export const findingsTake = defineFixHandler({
  apply: async (tx, stored, context) => {
    await addProducts(tx, stored, context);

    await writeLines(tx, {
      organizationId: stored.organizationId,
      products: listTaken(stored),
      without: stored.products.map(({ id }) => id),
    });

    await tx.brandDocument.update({ data: { findings: DbNull }, where: { id: stored.id } });

    await oweAcademy(tx, {
      organizationId: stored.organizationId,
      productIds: stored.products.map(({ id }) => id),
      userId: context.deciderId,
    });
  },
  audience: "company",
  model: MODEL,
  named: ({ id }) => id,
  op: "takeFindings",
  proposal: {
    rules:
      "takeFindings: { revision, products } adds what reading a connected site found to the company's page, by the keys list_sources gives in `found`. What's left out stops waiting. Reading the site again finds it again.",
    schema: takingSchema,
  },
  resolve: async (db, proposed) =>
    resolveTaking(db, { ...proposed, products: await nameProducts(db, proposed) }),
  revert: (_db, stored) =>
    Promise.resolve({
      effects: [],
      ok: true,
      stored: { ...stored, op: "leaveFindings" },
      unit: { id: stored.id, kind: "brandDocument" },
    }),
  stored: takenSchema.extend({ op: z.literal("takeFindings") }),
  table: sql`brand_documents`,
  targets: findingsTargets,
  toProposed: ({ findings, id, products }) => ({ id, products, revision: findings.revision }),
});

type Left = Taken & { op: "leaveFindings" };

/** What undoes it: the products leave the page and wait among what was found, as before. */
export const findingsLeave = defineFixHandler({
  apply: async (tx, stored, { now }) => {
    const ids = stored.products.map(({ id }) => id);
    await tx.product.updateMany({ data: { archivedAt: now }, where: { id: { in: ids } } });
    await writeLines(tx, { organizationId: stored.organizationId, products: [], without: ids });

    await tx.brandDocument.update({
      data: { findings: stored.findings },
      where: { id: stored.id },
    });
  },
  audience: "company",
  model: MODEL,
  named: ({ id }: Left) => id,
  op: "leaveFindings",
  resolve: async (db, stored: Left) => {
    const active = await db.product.count({
      where: { archivedAt: null, id: { in: stored.products.map(({ id }) => id) } },
    });

    return active === stored.products.length
      ? { effects: [], ok: true, stored, unit: { id: stored.id, kind: "brandDocument" } }
      : refuse("Some of these products already left the page.");
  },
  revert: (_db, stored) =>
    Promise.resolve({
      effects: [],
      ok: true,
      stored: { ...stored, op: "takeFindings" },
      unit: { id: stored.id, kind: "brandDocument" },
    }),
  stored: takenSchema.extend({ op: z.literal("leaveFindings") }),
  table: sql`brand_documents`,
  targets: findingsTargets,
  toProposed: (stored: Left) => stored,
});
