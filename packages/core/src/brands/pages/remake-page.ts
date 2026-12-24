import "server-only";
import { createHash } from "node:crypto";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toNameKey } from "../../library/products/product-keys";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { oweAcademy } from "../academy/owe-academy";
import { clearUntouchedCourses } from "../academy/team-courses";
import { getProductLines } from "../directory/_utils/page-line";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { keepProductClaims } from "./brand-page-claims";
import { sourceKey } from "./generation";
import { readBrandSite } from "./read-brand-site";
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

  const site = await prisma.brandSite.findUnique({
    where: { organizationId, removedAt: null, state: "ready" },
  });

  const [language] = site?.languages ?? [];

  if (!language) {
    return { status: "notFound" as const };
  }

  await startPages([{ again: true, language, organizationId }]);
  return { status: "started" as const };
}

type Run = { organizationId: string; runId: string };

/** Null when the website can't be read or names no product, so nothing on the page changes. */
export async function findProductsAgain({ organizationId, runId }: Run) {
  const row = await prisma.brandSite.findUnique({
    include: { organization: { include: { brandPages: { select: { language: true } } } } },
    where: { organizationId, removedAt: null, state: "ready" },
  });

  const domain = row?.organization.domain;
  const read = domain ? await readBrandSite(`https://${domain}/`) : null;

  if (!row || read?.status !== "read" || read.site.domain !== domain) {
    return null;
  }

  const { site } = read;

  const { data, provenance } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    isFirst: true,
    known: [],
    languages: row.organization.brandPages.map((page) => page.language),
    pages: site.pages,
  });

  const products = keepProductClaims({ pages: site.pages, products: data.products });

  return products.length > 0 ? { products, provenance: toProvenanceData(provenance), site } : null;
}

type FoundAgain = NonNullable<Awaited<ReturnType<typeof findProductsAgain>>>;

/** What our own reading of this website put on the page, unless someone at the company changed it. */
async function retireOldProducts(
  tx: TransactionClient,
  { found, organizationId }: { found: readonly string[]; organizationId: string },
): Promise<void> {
  const changed = await tx.contentFix.findMany({
    distinct: ["unitId"],
    select: { unitId: true },
    where: { organizationId, status: "applied" },
  });

  await tx.product.updateMany({
    data: { archivedAt: new Date() },
    where: {
      archivedAt: null,
      id: { notIn: [...found, ...changed.map(({ unitId }) => unitId)] },
      organizationId,
      websiteDocument: { isMain: true },
    },
  });
}

/** Each language's own words about the products, the ones it had already kept. */
async function writeLines(
  tx: TransactionClient,
  { organizationId, products }: { organizationId: string; products: FoundAgain["products"] },
): Promise<void> {
  const [pages, offered] = [
    await tx.brandPage.findMany({ where: { organizationId } }),
    await tx.product.findMany({
      select: { id: true, normalizedName: true },
      where: { archivedAt: null, organizationId },
    }),
  ];

  const offeredIds = new Set(offered.map(({ id }) => id));
  const idOf = new Map(offered.map(({ id, normalizedName }) => [normalizedName, id]));

  for (const page of pages) {
    const had = getProductLines(page).filter(({ productId }) => offeredIds.has(productId));

    const added = products.flatMap(({ lines, name }) => {
      const productId = idOf.get(toNameKey(name));
      const line = lines[page.language];
      const isNew = !had.some((row) => row.productId === productId);
      return productId && line && isNew ? [{ line, productId }] : [];
    });

    // oxlint-disable-next-line no-await-in-loop -- One connection runs a transaction's writes in turn.
    await tx.brandPage.update({
      data: { productLines: [...added, ...had], ...(!page.editedAt && { line: null }) },
      where: { id: page.id },
    });
  }
}

/** Puts what was found in the place of what our earlier reading did, and owes the courses again. */
export async function swapProducts({
  found: { products, provenance, site },
  language,
  organizationId,
}: Run & { found: FoundAgain; language: string }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const identityKey = sourceKey(organizationId);

    const text = {
      contentHash: createHash("sha256").update(site.pages).digest("hex"),
      extractedText: site.pages,
      fetchedAt: new Date(),
    };

    const source = await tx.source.upsert({
      create: {
        ...text,
        identityKey,
        kind: "official",
        language,
        readState: "read",
        title: site.siteName ?? site.domain,
        url: site.url,
      },
      update: text,
      where: { languageIdentity: { identityKey, language } },
    });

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

    await retireOldProducts(tx, { found: saved.map(({ productId }) => productId), organizationId });

    await writeLines(tx, { organizationId, products });
    await clearUntouchedCourses(tx, organizationId);

    const offered = await tx.product.findMany({
      select: { id: true },
      where: { archivedAt: null, organizationId },
    });

    await tx.academyWrite.deleteMany({ where: { product: { organizationId } } });
    await oweAcademy(tx, { organizationId, productIds: offered.map(({ id }) => id) });
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
