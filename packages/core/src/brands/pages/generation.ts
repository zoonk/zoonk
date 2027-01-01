import "server-only";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { type BrandSite as SiteRow, db, matching, sameAs, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { sitePageTags } from "../sites/get-site";
import { isTrueLine, keepProductClaims } from "./brand-page-claims";
import { decideBrandPage } from "./brand-page-policy";
import { type BrandSite, readBrandSite, searchForBrandSite } from "./read-brand-site";
import { type PageJob } from "./request-page";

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
    };
  }

  const read = await readBrandSite(`https://${domain}/`);

  if (read.status !== "unreachable" && read.site.domain !== domain) {
    await closePage({ ...run, state: "unreadable" });
    return null;
  }

  return { domain, language, site: read.status === "read" ? read.site : null };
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

export type FoundProducts = Awaited<ReturnType<typeof findPageProducts>>;
