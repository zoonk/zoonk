import "server-only";
import { createHash } from "node:crypto";
import { type BrandDescription, describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { saveFoundLinks } from "../links/save-found-links";
import { placeProducts, putFirst } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { holdsPassage, isTrueLine } from "./brand-page-claims";
import { type FoundProducts, type PageRun, closePage, sourceKey } from "./generation";
import { openClaimedPage, openPage } from "./open-page";
import { type BrandSite } from "./read-brand-site";
import { saveProducts } from "./save-products";

type Reading = Pick<PageRun, "language" | "runId"> & { site: BrandSite };

/**
 * The company's name and what it offers. A name its website never writes gives way to the site's own,
 * and a line that says more than its pages do is left for the company to write.
 */
export async function describeCompany({
  language,
  runId,
  site,
}: Reading): Promise<BrandDescription> {
  const { data } = await describeBrand({
    analytics: { traceId: runId },
    domain: site.domain,
    language,
    pages: site.pages,
  });

  return {
    line: isTrueLine({ line: data.line, pages: site.pages }) ? data.line : "",
    name: holdsPassage(site.pages, data.name) ? data.name : (site.siteName ?? site.domain),
  };
}

type Found = FoundProducts & PageRun & { company: BrandDescription; kind: string; site: BrandSite };

/** Null once it was closed or taken down, or when this run saved it already. */
async function findReading(
  tx: TransactionClient,
  { organizationId, runId }: Pick<Found, "organizationId" | "runId">,
) {
  const row = await tx.query.brandSites.findFirst({
    where: { organizationId, removedAt: { isNull: true }, runId },
  });

  return {
    isSaved: row !== undefined && ["draft", "found", "ready"].includes(row.state),
    row: row?.state === "reading" ? row : null,
  };
}

/**
 * Keeps what we understood of a company from its website: for whoever typed it to check, or as the
 * page of a company that showed it's theirs, or one staff made ahead. False when it was closed or
 * taken down meanwhile, or names nothing a page made ahead could show.
 */
export async function saveFoundCompany(input: Found): Promise<boolean> {
  const { company, kind, language, organizationId, products, site } = input;

  const saved = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    // The step can run again after it committed, and the logo still follows.
    const { isSaved, row } = await findReading(tx, input);

    if (!row) {
      return isSaved;
    }

    const isAhead = row.prospectedAt !== null && row.claimedAt === null;

    if (isAhead && products.length === 0) {
      return false;
    }

    const identity = { identityKey: sourceKey(organizationId), language };

    const [made] = await tx
      .insert(tables.sources)
      .values({
        ...identity,
        contentHash: createHash("sha256").update(site.pages).digest("hex"),
        extractedText: site.pages,
        fetchedAt: new Date(),
        kind: "official",
        readState: "read",
        title: company.name,
        url: site.url,
      })
      .onConflictDoNothing({ target: [tables.sources.language, tables.sources.identityKey] })
      .returning();

    const source = made ?? foundRow(await tx.query.sources.findFirst({ where: identity }));

    const website = await saveMainWebsite(tx, { domain: site.domain, organizationId });

    const lines = await saveProducts(tx, input, {
      sourceId: source.id,
      websiteDocumentId: website.id,
    });

    await placeProducts(tx, {
      arrange: (all) =>
        putFirst(
          lines.map(({ productId }) => productId),
          all,
        ),
      organizationId,
    });

    foundRow(
      await tx
        .update(tables.organizations)
        .set({ description: company.line || null, name: company.name, website: site.url })
        .where(eq(tables.organizations.id, organizationId))
        .returning({ id: tables.organizations.id }),
    );

    if (site.links) {
      await saveFoundLinks(tx, { links: site.links, organizationId });
    }

    foundRow(
      await tx
        .update(tables.brandSites)
        .set({ languages: [language], linkedSites: site.linked, siteKind: kind, state: "found" })
        .where(eq(tables.brandSites.organizationId, organizationId))
        .returning({ id: tables.brandSites.id }),
    );

    if (isAhead) {
      await openPage(tx, { organizationId, state: "ready" });
    } else {
      await openClaimedPage(tx, organizationId);
    }

    return true;
  });

  if (saved) {
    revalidateCourseContent(sitePageTags(organizationId));
  } else {
    await closePage({ ...input, state: "unreadable" });
  }

  return saved;
}
