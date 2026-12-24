import "server-only";
import { createHash } from "node:crypto";
import { type BrandDescription, describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { holdsPassage, keepProductClaims } from "./brand-page-claims";
import { type PageRun, sourceKey } from "./generation";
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

/** What the company sells, each shown by a passage of its website. */
export async function findCompanyProducts({ language, runId, site }: Reading) {
  const { data, provenance } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    known: [],
    languages: [language],
    pages: site.pages,
  });

  const products = keepProductClaims({ pages: site.pages, products: data.products });

  return {
    products: products.map(({ customersKnow, lines, name }) => ({
      customersKnow,
      line: lines[language] ?? "",
      name,
      uses: [],
    })),
    provenance: toProvenanceData(provenance),
  };
}

type Found = Reading &
  Awaited<ReturnType<typeof findCompanyProducts>> & { company: BrandDescription; kind: string };

/**
 * Keeps what we understood of a company from its website, for whoever typed it to check. Nothing is
 * written for its customers yet: that waits until someone shows the company is theirs.
 */
export async function saveFoundCompany(input: Found): Promise<boolean> {
  const { company, kind, language, organizationId, products, provenance, runId, site } = input;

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

    await saveProducts(
      tx,
      {
        organizationId,
        page: { customersKnow: "", products },
        provenance,
        site,
        translation: false,
      },
      { sourceId: source.id, websiteDocumentId: website.id },
    );

    await tx.organization.update({
      data: { description: company.line, name: company.name, website: site.url },
      where: { id: organizationId },
    });

    await tx.brandSite.update({
      data: { languages: [language], siteKind: kind, state: "found" },
      where: { organizationId },
    });

    return true;
  });

  if (saved) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return saved;
}
