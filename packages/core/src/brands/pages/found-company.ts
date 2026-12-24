import "server-only";
import { createHash } from "node:crypto";
import { type BrandDescription, describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { holdsPassage } from "./brand-page-claims";
import { type PageRun, type PageToPublish, sourceKey } from "./generation";
import { type BrandSite } from "./read-brand-site";
import { saveProducts } from "./save-products";

type Reading = PageRun & { site: BrandSite };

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

  const saved = await prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const row = await tx.brandSite.findUnique({
      where: { organizationId, removedAt: null, runId, state: "reading" },
    });

    if (!row) {
      return false;
    }

    const identity = { identityKey: sourceKey(organizationId), language };

    const source = await tx.source.upsert({
      create: {
        ...identity,
        contentHash: createHash("sha256").update(site.pages).digest("hex"),
        extractedText: site.pages,
        fetchedAt: new Date(),
        kind: "official",
        readState: "read",
        title: company.name,
        url: site.url,
      },
      update: {},
      where: { languageIdentity: identity },
    });

    const website = await saveMainWebsite(tx, { domain: site.domain, organizationId });

    await saveProducts(tx, input, { sourceId: source.id, websiteDocumentId: website.id });

    await tx.organization.update({
      data: { description: company.line, name: company.name, website: site.url },
      where: { id: organizationId },
    });

    await tx.brandSite.update({
      data: { languages: [language], linkedSites: site.linked, siteKind: kind, state: "found" },
      where: { organizationId },
    });

    return true;
  });

  if (saved) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return saved;
}
