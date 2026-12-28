import "server-only";
import { createHash } from "node:crypto";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toNameKey } from "../../library/products/product-keys";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { oweAcademy } from "../academy/owe-academy";
import { clearUntouchedCourses, listChanged } from "../academy/team-courses";
import { type ProductLine } from "../products/product-lines";
import { placeProducts, putFirst } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { keepProductClaims } from "./brand-page-claims";
import { decideBrandPage } from "./brand-page-policy";
import { sourceKey } from "./generation";
import { type BrandSite, readBrandSite } from "./read-brand-site";
import { saveProducts } from "./save-products";
import { startPages } from "./start-pages";

/**
 * Staff ask for a page's products and courses to be found and written again. The page stays up as it
 * is until they are.
 */
export async function remakeBrandPage({
  approval,
  organizationId,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "remakeBrandPage", organizationId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const site = await db.query.brandSites.findFirst({
    where: { organizationId, removedAt: { isNull: true }, state: "ready" },
  });

  const [language] = site?.languages ?? [];

  if (!language) {
    return { status: "notFound" as const };
  }

  await startPages([{ again: true, language, organizationId }]);
  return { status: "started" as const };
}

type Run = { organizationId: string; runId: string };

/**
 * What the website says now. Null when it can't be read, or became one we make no page for: the page
 * stays as it is, and staff decide what to do with it.
 */
export async function readSiteAgain({ organizationId, runId }: Run): Promise<BrandSite | null> {
  const row = await db.query.brandSites.findFirst({
    where: { organizationId, removedAt: { isNull: true }, state: "ready" },
    with: { organization: { columns: { domain: true } } },
  });

  const domain = row?.organization.domain;
  const read = domain ? await readBrandSite(`https://${domain}/`) : null;

  if (!row || read?.status !== "read" || read.site.domain !== domain) {
    return null;
  }

  const { kind } = await judgeBrandSite({
    analytics: { traceId: runId },
    domain,
    pages: read.site.pages,
  });

  const decision = decideBrandPage(kind);
  const isAllowed = decision === "make" || (decision === "ownerOnly" && row.claimedAt !== null);
  return isAllowed ? read.site : null;
}

/** Null when the website names no product, so nothing on the page changes. */
export async function findProductsAgain({
  organizationId,
  runId,
  site,
}: Run & { site: BrandSite }) {
  const pages = await db.query.brandPages.findMany({
    columns: { language: true },
    where: { organizationId },
  });

  const { data, provenance } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    isFirst: true,
    known: [],
    languages: pages.map((page) => page.language),
    pages: site.pages,
  });

  const products = keepProductClaims({ pages: site.pages, products: data.products });

  return products.length > 0 ? { products, provenance: toProvenanceData(provenance), site } : null;
}

type FoundAgain = NonNullable<Awaited<ReturnType<typeof findProductsAgain>>>;

/**
 * What this website put on the page follows what it says now: a product it dropped leaves, and one it
 * names again comes back. What someone at the company changed or took off stays as they left it.
 */
async function offerWhatWasFound(
  tx: TransactionClient,
  { found, organizationId }: { found: readonly string[]; organizationId: string },
): Promise<void> {
  const changed = await listChanged(tx, organizationId);
  const ours = { organizationId, websiteDocument: { isMain: true } } satisfies Filter<"products">;

  await tx
    .update(tables.products)
    .set({ archivedAt: new Date() })
    .where(
      matching.products({
        ...ours,
        archivedAt: { isNull: true },
        id: { notIn: [...found, ...changed] },
      }),
    );

  await tx
    .update(tables.products)
    .set({ archivedAt: null })
    .where(
      matching.products({
        ...ours,
        archivedAt: { isNotNull: true },
        id: { in: [...found], notIn: [...changed] },
      }),
    );
}

/** Each language's own words about the products, the ones it had already kept. New ones lead. */
async function writeLines(
  tx: TransactionClient,
  {
    organizationId,
    products,
    saved,
  }: { organizationId: string; products: FoundAgain["products"]; saved: readonly ProductLine[] },
): Promise<void> {
  const [pages, written] = [
    await tx.query.brandPages.findMany({ columns: { language: true }, where: { organizationId } }),
    await tx.query.productWords.findMany({
      columns: { language: true, productId: true },
      where: { product: { organizationId } },
    }),
  ];

  const offered = await tx.query.products.findMany({
    columns: { id: true, normalizedName: true },
    where: { archivedAt: { isNull: true }, organizationId },
  });

  const idOf = new Map(offered.map(({ id, normalizedName }) => [normalizedName, id]));

  const lines = pages.flatMap(({ language }) =>
    products.flatMap(({ lines: found, name }) => {
      const productId = idOf.get(toNameKey(name));
      const line = found[language];
      return productId && line ? [{ language, line, productId }] : [];
    }),
  );

  if (lines.length > 0) {
    await tx.insert(tables.productWords).values(lines).onConflictDoNothing();
  }

  const had = new Set(written.map(({ productId }) => productId));
  const added = saved.map(({ productId }) => productId).filter((id) => !had.has(id));

  await placeProducts(tx, { arrange: (all) => putFirst(added, all), organizationId });

  await tx
    .update(tables.brandPages)
    .set({ line: null })
    .where(matching.brandPages({ editedAt: { isNull: true }, organizationId }));
}

/**
 * Puts what was found in the place of what our earlier reading did, and owes the courses again.
 * False when the page was taken down or moved to another website meanwhile.
 */
export async function swapProducts({
  found: { products, provenance, site },
  language,
  organizationId,
}: Run & { found: FoundAgain; language: string }): Promise<boolean> {
  const isSwapped = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const isUp = await tx.$count(
      tables.brandSites,
      matching.brandSites({
        organization: { domain: site.domain },
        organizationId,
        removedAt: { isNull: true },
        state: "ready",
      }),
    );

    if (isUp === 0) {
      return false;
    }

    const identityKey = sourceKey(organizationId);

    const text = {
      contentHash: createHash("sha256").update(site.pages).digest("hex"),
      extractedText: site.pages,
      fetchedAt: new Date(),
    };

    const source = foundRow(
      await tx
        .insert(tables.sources)
        .values({
          ...text,
          identityKey,
          kind: "official",
          language,
          readState: "read",
          title: site.siteName ?? site.domain,
          url: site.url,
        })
        .onConflictDoUpdate({
          set: text,
          target: [tables.sources.language, tables.sources.identityKey],
        })
        .returning(),
    );

    const website = await saveMainWebsite(tx, { domain: site.domain, organizationId });

    const saved = await saveProducts(
      tx,
      {
        organizationId,
        products: products.map(({ customersKnow, lines, name }) => ({
          customersKnow,
          line: lines[language] ?? name,
          name,
        })),
        provenance,
        site,
      },
      { sourceId: source.id, websiteDocumentId: website.id },
    );

    await offerWhatWasFound(tx, { found: saved.map(({ productId }) => productId), organizationId });

    await writeLines(tx, { organizationId, products, saved });
    await clearUntouchedCourses(tx, organizationId);

    const offered = await tx.query.products.findMany({
      columns: { id: true },
      where: { archivedAt: { isNull: true }, organizationId },
    });

    await tx
      .delete(tables.academyWrites)
      .where(matching.academyWrites({ product: { organizationId } }));

    await oweAcademy(tx, { organizationId, productIds: offered.map(({ id }) => id) });
    return true;
  });

  if (isSwapped) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return isSwapped;
}
