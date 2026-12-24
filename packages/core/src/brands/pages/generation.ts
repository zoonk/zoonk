import "server-only";
import { createHash } from "node:crypto";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { type BrandSite as SiteRow, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { oweAcademy } from "../academy/owe-academy";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { isTrueLine, keepProductClaims } from "./brand-page-claims";
import { decideBrandPage } from "./brand-page-policy";
import { type BrandSite, readBrandSite, searchForBrandSite } from "./read-brand-site";
import { type PageJob } from "./request-page";
import { saveProducts } from "./save-products";

export type PageRun = PageJob & { runId: string };
type Reading = PageRun & { site: BrandSite };
/** Names the text a company's page was made from. */
export const sourceKey = (id: string) => `brand-site:${id}`;

export async function beginPage(run: PageRun) {
  const { organizationId, language, runId } = run;

  const row = await prisma.brandSite.findUnique({
    include: { organization: true },
    where: { languages: { has: language }, organizationId, removedAt: null },
  });

  const domain = row?.organization.domain;

  if (!row || !domain) {
    return null;
  }

  if (row.state !== "reading") {
    return null;
  }

  const changed = await prisma.brandSite.updateMany({
    data: { runId },
    where: { organizationId, removedAt: null, runId: row.runId, state: "reading" },
  });

  if (!changed.count) {
    return null;
  }

  // Its team adds what else it has before anything is written. A page made ahead has no team yet.
  const stopsAtCompany = row.prospectedAt === null || row.claimedAt !== null;

  // What the company's team told us stands in for a site we couldn't read.
  const described = row.claimedAt
    ? await prisma.source.findFirst({ where: { identityKey: sourceKey(organizationId) } })
    : null;

  if (described?.extractedText) {
    return {
      domain,
      language,
      site: {
        domain,
        linked: [],
        pages: described.extractedText,
        siteName: null,
        url: `https://${domain}/`,
      },
      stopsAtCompany,
    };
  }

  const read = await readBrandSite(`https://${domain}/`);

  if (read.status !== "unreachable" && read.site.domain !== domain) {
    await closePage({ ...run, state: "unreadable" });
    return null;
  }

  return { domain, language, site: read.status === "read" ? read.site : null, stopsAtCompany };
}

/** Only a judged site keeps its kind: without one, the next ask reads the site again. */
export async function closePage({
  organizationId,
  runId,
  state,
  siteKind = null,
}: PageRun & { state: SiteRow["state"]; siteKind?: string | null }) {
  await prisma.brandSite.updateMany({
    data: { siteKind, state },
    where: { organizationId, removedAt: null, runId, state: "reading" },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

export async function searchPage({ domain, runId }: { domain: string; runId: string }) {
  return searchForBrandSite({ analytics: { traceId: runId }, domain });
}

export async function assessPage(input: Reading) {
  const { site, runId, organizationId } = input;

  const { kind, language } = await judgeBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    pages: site.pages,
  });

  const decision = decideBrandPage(kind);

  const row = await prisma.brandSite.findUnique({
    where: { organizationId, removedAt: null, runId, state: "reading" },
  });

  if (!row) {
    return null;
  }

  const target = language ?? input.language;
  const refusedState = decision === "refuse" ? "refused" : "unreadable";
  const needsProof = decision === "ownerOnly" && !row.claimedAt;

  if (decision === "refuse" || decision === "askForSite" || needsProof) {
    await closePage({ ...input, siteKind: kind, state: needsProof ? "needsProof" : refusedState });

    return null;
  }

  // The page's wait shows the site as read from here.
  await prisma.brandSite.updateMany({
    data: { siteKind: kind },
    where: { organizationId, removedAt: null, runId, state: "reading" },
  });

  revalidateCourseContent(sitePageTags(organizationId));
  return { kind, language: target };
}

/** What the website offers: each product is a claim until the pages are found to say it. */
export async function findPageProducts({ language, runId, site }: Reading) {
  const { data, provenance } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    isFirst: true,
    known: [],
    languages: [language],
    pages: site.pages,
  });

  return {
    name: data.company || site.siteName || site.domain,
    products: keepProductClaims({ pages: site.pages, products: data.products }).map(
      ({ customersKnow, lines, name }) => ({
        customersKnow: isTrueLine({ line: customersKnow, pages: site.pages }) ? customersKnow : "",
        line: lines[language] ?? "",
        name,
      }),
    ),
    provenance: toProvenanceData(provenance),
  };
}

type FoundPage = Awaited<ReturnType<typeof findPageProducts>>;
export type PageToPublish = FoundPage & Reading & { kind: string };

/**
 * Puts the page up with its products, and owes their courses in the same write: its line and
 * courses arrive after. False when it was closed or taken down meanwhile.
 */
export async function publishPage(input: PageToPublish): Promise<boolean> {
  const { language, name, organizationId, products, provenance, runId, site } = input;

  if (products.length === 0) {
    await closePage({ ...input, state: "unreadable" });
    return false;
  }

  const isUp = await prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const key = { language, organizationId };
    const written = await tx.brandPage.findUnique({ where: { organizationLanguage: key } });

    // The step can run again after its page committed, and its logo and courses still follow.
    if (written) {
      return written.runId === provenance.runId;
    }

    const row = await tx.brandSite.findUnique({
      where: { organizationId, removedAt: null, runId, state: "reading" },
    });

    if (!row) {
      return false;
    }

    const source = await tx.source.upsert({
      create: {
        contentHash: createHash("sha256").update(site.pages).digest("hex"),
        extractedText: site.pages,
        fetchedAt: new Date(),
        identityKey: sourceKey(organizationId),
        kind: "official",
        language,
        readState: "read",
        title: name,
        url: site.url,
      },
      update: {},
      where: { languageIdentity: { identityKey: sourceKey(organizationId), language } },
    });

    const website = await saveMainWebsite(tx, { domain: site.domain, organizationId });

    const productLines = await saveProducts(tx, input, {
      sourceId: source.id,
      websiteDocumentId: website.id,
    });

    await tx.brandPage.create({ data: { ...key, ...provenance, example: "", productLines } });

    await tx.organization.update({
      data: { name, website: site.url },
      where: { id: organizationId },
    });

    await tx.brandSite.update({
      data: { languages: [language], siteKind: input.kind, state: "ready" },
      where: { organizationId },
    });

    await oweAcademy(tx, {
      organizationId,
      productIds: productLines.map((product) => product.productId),
    });

    return true;
  });

  if (isUp) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return isUp;
}
