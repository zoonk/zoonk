import "server-only";
import { type BrandDescription, describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { saveFoundLinks } from "../words/save-found-links";
import { holdsPassage } from "./brand-page-claims";
import { type PageRun, type PageToPublish } from "./generation";
import { type BrandSite } from "./read-brand-site";
import { saveProducts } from "./save-products";
import { sourceKey } from "./source-key";

type Reading = Pick<PageRun, "language" | "runId"> & { site: BrandSite };

/** The company's name and what it offers. A name its website never writes gives way to the site's own. */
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

  return holdsPassage(site.pages, data.name)
    ? data
    : { ...data, name: site.siteName ?? site.domain };
}

type Found = PageToPublish & { company: BrandDescription };

/**
 * Keeps what we understood of a company from its website, for whoever typed it to check. Nothing is
 * written for its customers yet: that waits until someone shows the company is theirs.
 */
export async function saveFoundCompany(input: Found): Promise<boolean> {
  const { company, kind, language, organizationId, runId, site } = input;

  const saved = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const row = await tx.query.brandSites.findFirst({
      where: {
        organizationId,
        removedAt: { isNull: true },
        runId,
        state: { in: ["found", "reading"] },
      },
    });

    // The step can run again after it committed, and the logo still follows.
    if (!row || row.state === "found") {
      return row !== undefined;
    }

    const identity = { identityKey: sourceKey(organizationId), language };

    const [made] = await tx
      .insert(tables.sources)
      .values({
        ...identity,
        contentHash: sha256(site.pages),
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

    await saveProducts(tx, input, { sourceId: source.id, websiteDocumentId: website.id });

    foundRow(
      await tx
        .update(tables.organizations)
        .set({ description: company.line, name: company.name, website: site.url })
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

    return true;
  });

  if (saved) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return saved;
}
