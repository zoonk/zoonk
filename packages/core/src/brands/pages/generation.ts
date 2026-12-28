import "server-only";
import { createHash } from "node:crypto";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { type BrandSite as SiteRow, db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { oweAcademy } from "../academy/owe-academy";
import { writeProductLines } from "../products/product-lines";
import { placeProducts, putFirst } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { saveFoundLinks } from "../words/save-found-links";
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

  const row = await db.query.brandSites.findFirst({
    where: {
      languages: { arrayContains: [language] },
      organizationId,
      removedAt: { isNull: true },
    },
    with: { organization: true },
  });

  const domain = row?.organization.domain;

  if (!row || !domain) {
    return null;
  }

  if (row.state !== "reading") {
    return null;
  }

  const changed = await db
    .update(tables.brandSites)
    .set({ runId })
    .where(
      matching.brandSites({
        organizationId,
        removedAt: { isNull: true },
        runId: sameAs(row.runId),
        state: "reading",
      }),
    );

  if (!(changed.rowCount ?? 0)) {
    return null;
  }

  // Its team adds what else it has before anything is written. A page made ahead has no team yet.
  const stopsAtCompany = row.prospectedAt === null || row.claimedAt !== null;

  // What the company's team told us stands in for a site we couldn't read.
  const described = row.claimedAt
    ? await db.query.sources.findFirst({ where: { identityKey: sourceKey(organizationId) } })
    : null;

  if (described?.extractedText) {
    return {
      domain,
      language,
      site: {
        domain,
        linked: [],
        links: null,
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
  await db
    .update(tables.brandSites)
    .set({ siteKind, state })
    .where(
      matching.brandSites({ organizationId, removedAt: { isNull: true }, runId, state: "reading" }),
    );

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

  const row = await db.query.brandSites.findFirst({
    where: { organizationId, removedAt: { isNull: true }, runId, state: "reading" },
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
  await db
    .update(tables.brandSites)
    .set({ siteKind: kind })
    .where(
      matching.brandSites({ organizationId, removedAt: { isNull: true }, runId, state: "reading" }),
    );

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

  const isUp = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const key = { language, organizationId };
    const written = await tx.query.brandPages.findFirst({ where: key });

    // The step can run again after its page committed, and its logo and courses still follow.
    if (written) {
      return written.runId === provenance.runId;
    }

    const row = await tx.query.brandSites.findFirst({
      where: { organizationId, removedAt: { isNull: true }, runId, state: "reading" },
    });

    if (!row) {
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
        title: name,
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

    await tx.insert(tables.brandPages).values({ ...key, ...provenance, example: "" });
    await writeProductLines(tx, { language, lines });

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
        .set({ name, website: site.url })
        .where(eq(tables.organizations.id, organizationId))
        .returning({ id: tables.organizations.id }),
    );

    if (site.links) {
      await saveFoundLinks(tx, { links: site.links, organizationId });
    }

    foundRow(
      await tx
        .update(tables.brandSites)
        .set({ languages: [language], siteKind: input.kind, state: "ready" })
        .where(eq(tables.brandSites.organizationId, organizationId))
        .returning({ id: tables.brandSites.id }),
    );

    await oweAcademy(tx, { organizationId, productIds: lines.map((product) => product.productId) });

    return true;
  });

  if (isUp) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return isUp;
}
