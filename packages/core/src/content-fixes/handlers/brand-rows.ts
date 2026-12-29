import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { readSocialLink } from "@zoonk/utils/social-link";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { toNameKey } from "../../library/products/product-keys";
import { type FixScope } from "../_utils/fix-scope";
import { type Json } from "../_utils/resolved-change";
import {
  companyWebsiteProblem,
  customersKnowSchema,
  findProductWebsite,
  productNameProblem,
} from "./company-products";
import { sharedRowHandler } from "./shared-row";

const text = z.string().trim().min(1);
const date = z.iso.date().nullable();

function toDay(value: Date | null): string | null {
  return value?.toISOString().slice(0, 10) ?? null;
}

function toDate(value: string | null | undefined): Date | null | undefined {
  return typeof value === "string" ? new Date(value) : value;
}

async function productCourseIds(db: TransactionClient, productId: string): Promise<string[]> {
  const courses = await db.query.courses.findMany({ columns: { id: true }, where: { productId } });
  return courses.map((course) => course.id);
}

/**
 * Research and learners find a product or release by its name's key, and research saves a reading
 * under that key, so a name that changes the key would make a second row on the next reading.
 */
function keyProblem({ name, row }: { name: Json | undefined; row: Record<string, Json> }) {
  const key = row.normalizedName;

  return typeof name === "string" && name !== row.name && toNameKey(name) !== key
    ? `name must keep its lookup key ${JSON.stringify(key)}: only its case, spaces and punctuation can change, since research finds the row by it and another name would make a second row.`
    : null;
}

async function companyProductProblem(
  db: TransactionClient,
  {
    id,
    next,
    organizationId,
    row,
  }: { id: string; next: Record<string, Json>; organizationId: string; row: Record<string, Json> },
) {
  const problem = await productNameProblem(db, { id, name: text.parse(next.name), organizationId });

  if (problem || row.website === next.website) {
    return problem;
  }

  const place = await findProductWebsite(db, {
    current: { website: text.parse(row.website), websiteDocumentId: null },
    organizationId,
    website: text.parse(next.website),
  });

  return "problem" in place ? place.problem : null;
}

/** A product that moved to another website leaves with that one, and stops reading the former's page. */
async function moved(tx: TransactionClient, { id, website }: { id: string; website?: string }) {
  if (!website) {
    return {};
  }

  const product = foundRow(await tx.query.products.findFirst({ where: { id } }));
  const { organizationId, websiteDocumentId } = product;
  const place = await findProductWebsite(tx, { current: product, organizationId, website });

  return "problem" in place || place.websiteDocumentId === websiteDocumentId
    ? {}
    : { ...place, websiteSourceId: null };
}

/** Research keeps finding a renamed product by the name its pages still use. */
async function renamed(tx: TransactionClient, { id, name }: { id: string; name?: string }) {
  if (!name) {
    return {};
  }

  const product = foundRow(await tx.query.products.findFirst({ where: { id } }));
  const normalizedName = toNameKey(name);

  return normalizedName === product.normalizedName
    ? {}
    : {
        aliases: [
          ...new Set([
            ...product.aliases.filter((alias) => alias !== normalizedName),
            product.normalizedName,
          ]),
        ],
        normalizedName,
      };
}

const productFields = {
  customersKnow: customersKnowSchema,
  description: text,
  name: text,
  website: webUrlSchema,
};

export const productSet = sharedRowHandler({
  audience: "everyone",
  fields: productFields,
  load: async (db, id) => {
    const [row, courseIds] = await Promise.all([
      db.query.products.findFirst({
        columns: {
          archivedAt: true,
          customersKnow: true,
          description: true,
          name: true,
          normalizedName: true,
          organizationId: true,
          website: true,
        },
        where: { id },
      }),
      productCourseIds(db, id),
    ]);

    return (
      row && {
        problem: row.archivedAt ? "This product is archived. Restore it first." : undefined,
        roots: { courseIds },
        row: {
          customersKnow: row.customersKnow,
          description: row.description,
          name: row.name,
          normalizedName: row.normalizedName,
          website: row.website,
        },
        unit: { id, kind: "product" },
      }
    );
  },
  model: "Product",
  rules:
    "A product research saved. name may change only its case, spaces and punctuation (research and learners find it by its key). Course titles made from it keep theirs (fix them with Course set); plans studying its courses re-plan at their next planning write.",
  table: "products",
  validate: (row, next, { db, id, scope }) =>
    scope.kind === "company"
      ? companyProductProblem(db, { id, next, organizationId: scope.organizationId, row })
      : keyProblem({ name: next.name, row }),
  write: async (tx, id, values) => {
    const data = z.object(productFields).partial().parse(values);

    foundRow(
      await tx
        .update(tables.products)
        .set({
          ...data,
          ...(await renamed(tx, { id, ...data })),
          ...(await moved(tx, { id, ...data })),
        })
        .where(eq(tables.products.id, id))
        .returning({ id: tables.products.id }),
    );
  },
});

const releaseFields = {
  name: text,
  releasedAt: date,
  releasedMonthOnly: z.boolean(),
  supportEndsAt: date,
  version: text.nullable(),
};

function releaseDateProblem(next: Record<string, Json>): string | null {
  if (!next.releasedMonthOnly) {
    return null;
  }

  return typeof next.releasedAt === "string" && next.releasedAt.endsWith("-01")
    ? null
    : "A release dated only by month has releasedAt on that month's first day.";
}

export const productReleaseSet = sharedRowHandler({
  fields: releaseFields,
  load: async (db, id) => {
    const row = await db.query.productReleases.findFirst({ where: { id } });

    return (
      row && {
        roots: { courseIds: await productCourseIds(db, row.productId) },
        row: {
          name: row.name,
          normalizedName: row.normalizedName,
          releasedAt: toDay(row.releasedAt),
          releasedMonthOnly: row.releasedMonthOnly,
          supportEndsAt: toDay(row.supportEndsAt),
          version: row.version,
        },
        unit: { id: row.productId, kind: "product" },
      }
    );
  },
  model: "ProductRelease",
  rules:
    "A release research saved. Dates are YYYY-MM-DD; a release dated only by month (releasedMonthOnly) has the month's first day. Its dates decide which release is current, so new goals link by them and main courses move to the release they make current. name may change only its case, spaces and punctuation. A later reading of the releases page that states a date writes it again.",
  table: "product_releases",
  validate: (row, next) => keyProblem({ name: next.name, row }) ?? releaseDateProblem(next),
  write: (tx, id, values) => {
    const data = z.object(releaseFields).partial().parse(values);

    return tx
      .update(tables.productReleases)
      .set({
        ...data,
        releasedAt: toDate(data.releasedAt),
        supportEndsAt: toDate(data.supportEndsAt),
      })
      .where(eq(tables.productReleases.id, id))
      .returning()
      .then(foundRow);
  },
});

const linksSchema = z
  .array(
    webUrlSchema.refine((link) => readSocialLink(link).status === "ready", {
      error:
        "must be its own page on a social network, such as https://www.linkedin.com/company/papertrail",
    }),
  )
  .transform((links) =>
    links.flatMap((link) => {
      const page = readSocialLink(link);
      return page.status === "ready" ? [page.link] : [];
    }),
  )
  .refine(
    (links) => new Set(links.map((link) => getSocialNetwork(link)?.name)).size === links.length,
    { error: "Each network appears once" },
  )
  .nullable()
  .meta({
    description:
      "Its own pages on social networks, one per network, in the order shown. [] shows none; null lets Zoonk look for them",
  });

const brandFields = { description: text, links: linksSchema, name: text, website: webUrlSchema };

/**
 * Staff change a brand research wrote, claimed or not; other organizations belong to an account. A
 * company changes its own.
 */
function brandProblem(
  scope: FixScope,
  row: { brandSite: unknown; domain: string | null; kind: string },
  members: number,
): string | undefined {
  const written = row.kind === "brand" && row.domain !== null;

  return scope.kind === "company" || (written && (members === 0 || row.brandSite !== null))
    ? undefined
    : "Only a brand research wrote (one with a domain, and with a page if it has members) can be fixed; accounts own the rest.";
}

export const organizationSet = sharedRowHandler({
  audience: "everyone",
  fields: brandFields,
  load: async (db, id, scope) => {
    const [row, members, courses] = await Promise.all([
      db.query.organizations.findFirst({
        columns: {
          description: true,
          domain: true,
          kind: true,
          links: true,
          name: true,
          website: true,
        },
        where: { id },
        with: { brandSite: { columns: { id: true } } },
      }),
      db.$count(tables.members, eq(tables.members.organizationId, id)),
      db.query.courses.findMany({ columns: { id: true }, where: { organizationId: id } }),
    ]);

    return (
      row && {
        problem: brandProblem(scope, row, members),
        roots: { courseIds: courses.map((course) => course.id) },
        row: {
          description: row.description,
          links: row.links,
          name: row.name,
          website: row.website,
        },
        unit: { id, kind: "organization" },
      }
    );
  },
  model: "Organization",
  rules:
    "A brand research wrote: it has a domain, and a page if it has members. Its slug and domain stay, so course addresses keep working.",
  table: "organizations",
  validate: (row, next, { db, scope }) =>
    scope.kind === "company" && next.website !== row.website
      ? companyWebsiteProblem(db, {
          organizationId: scope.organizationId,
          website: text.parse(next.website),
        })
      : null,
  write: (tx, id, values) =>
    tx
      .update(tables.organizations)
      .set(z.object(brandFields).partial().parse(values))
      .where(eq(tables.organizations.id, id))
      .returning()
      .then(foundRow),
});
