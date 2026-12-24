import "server-only";
import { createHash } from "node:crypto";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { judgeBrandExplorer } from "@zoonk/ai/tasks/brands/check-brand-explorer";
import {
  type BrandExplorer,
  writeBrandExplorer,
} from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { writeBrandPage } from "@zoonk/ai/tasks/brands/write-brand-page";
import { type BrandSite as SiteRow, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { copyBrandLogo } from "../../library/products/product-media";
import { sitePageTags } from "../sites/get-site";
import { saveMainWebsite } from "../websites/main-website";
import { keepBrandPageClaims } from "./brand-page-claims";
import { decideBrandPage } from "./brand-page-policy";
import { buildExplorerActivity } from "./explorer-activity";
import { readBrandIcon } from "./read-brand-icon";
import { type BrandSite, readBrandSite, searchForBrandSite } from "./read-brand-site";
import { type PageJob } from "./request-page";
import { saveProducts } from "./save-products";

export type PageRun = PageJob & { runId: string };
type Reading = PageRun & { site: BrandSite };
/** Names the text a company's page was written from. */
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

  if (row.state === "ready") {
    if (
      !row.claimedAt ||
      (await prisma.brandPage.findUnique({
        where: { organizationLanguage: { language, organizationId } },
      }))
    ) {
      return null;
    }

    const source = await prisma.source.findFirst({
      where: { identityKey: sourceKey(organizationId) },
    });

    if (!source?.extractedText || !source.url) {
      return null;
    }

    return {
      domain,
      language,
      site: {
        domain,
        iconUrl: null,
        pages: source.extractedText,
        siteName: null,
        themeColor: null,
        url: source.url,
      },
      translation: true,
    };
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
        iconUrl: null,
        pages: described.extractedText,
        siteName: null,
        themeColor: null,
        url: `https://${domain}/`,
      },
      translation: false,
    };
  }

  const read = await readBrandSite(`https://${domain}/`);

  if (read.status !== "unreachable" && read.site.domain !== domain) {
    await closePage({ ...run, state: "unreadable" });
    return null;
  }

  return { domain, language, site: read.status === "read" ? read.site : null, translation: false };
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

export async function writePage({ site, language, runId }: Reading) {
  const { data, provenance } = await writeBrandPage({
    analytics: { traceId: runId },
    domain: site.domain,
    language,
    pages: site.pages,
  });

  return {
    page: keepBrandPageClaims({ pages: site.pages, words: data }).page,
    provenance: toProvenanceData(provenance),
  };
}

type Written = Awaited<ReturnType<typeof writePage>>;
export type Save = Reading & Written & { kind: string; translation: boolean };

export async function publishWords(input: Save) {
  const { language, organizationId, page, provenance, runId, site, translation } = input;

  if (!page.name || !page.question || !page.problems[0]) {
    await closePage({ ...input, state: "unreadable" });
    return null;
  }

  const saved = await prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const key = { language, organizationId };
    const written = await tx.brandPage.findUnique({ where: { organizationLanguage: key } });

    // The step can run again after its words committed, and its piece and logo still follow.
    if (written) {
      return written.runId === provenance.runId && !written.editedAt ? written.id : null;
    }

    const row = await tx.brandSite.findUnique({
      where: {
        organizationId,
        removedAt: null,
        ...(translation
          ? { languages: { has: language }, state: "ready" }
          : { runId, state: "reading" }),
      },
    });

    if (!row) {
      return null;
    }

    const source = await tx.source.upsert({
      create: {
        contentHash: createHash("sha256").update(site.pages).digest("hex"),
        extractedText: site.pages,
        fetchedAt: new Date(),
        identityKey: sourceKey(organizationId),
        kind: "official",
        language: translation ? (row.languages[0] ?? language) : language,
        readState: "read",
        title: page.name,
        url: site.url,
      },
      update: {},
      where: {
        languageIdentity: {
          identityKey: sourceKey(organizationId),
          language: translation ? (row.languages[0] ?? language) : language,
        },
      },
    });

    const website = await saveMainWebsite(tx, { domain: site.domain, organizationId });

    const productLines = await saveProducts(tx, input, {
      sourceId: source.id,
      websiteDocumentId: website.id,
    });

    const stored = await tx.brandPage.create({
      data: { ...key, ...provenance, example: page.example, productLines, question: page.question },
    });

    await tx.brandProblem.createMany({
      data: page.problems.map((title, starterPosition) => ({
        ...key,
        ...provenance,
        answerable: true,
        identityKey: getProblemIdentityKey(title),
        starterPosition,
        summary: title,
        title,
      })),
      skipDuplicates: true,
    });

    if (!translation) {
      await tx.organization.update({
        data: { name: page.name, website: site.url },
        where: { id: organizationId },
      });

      await tx.brandSite.update({
        data: { languages: [language], siteKind: input.kind, state: "ready" },
        where: { organizationId },
      });
    }

    return stored.id;
  });

  if (saved) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return saved;
}

export async function writePiece({ site, runId, language }: Reading) {
  const { data } = await writeBrandExplorer({
    analytics: { traceId: runId },
    domain: site.domain,
    language,
    pages: site.pages,
  });

  return buildExplorerActivity(data).ok ? data : null;
}

export async function checkPiece({
  pageId,
  explorer,
  company,
  organizationId,
  runId,
}: {
  pageId: string;
  explorer: BrandExplorer;
  company: string;
  organizationId: string;
  runId: string;
}) {
  if ((await judgeBrandExplorer({ analytics: { traceId: runId }, company, explorer })) !== "fits") {
    return;
  }

  await prisma.brandPage.updateMany({
    data: { explorer },
    where: {
      editedAt: null,
      id: pageId,
      organization: { brandSite: { removedAt: null } },
      organizationId,
    },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

export async function saveIdentity({ site, organizationId, runId }: Reading) {
  const icon = await readBrandIcon(site);

  const color =
    icon?.color ??
    (site.themeColor && /^#[0-9a-f]{6}$/iu.test(site.themeColor) ? site.themeColor : null);

  if (!color && !icon) {
    return;
  }

  await prisma.brandSite.updateMany({
    data: { color },
    where: { color: null, organizationId, removedAt: null, runId },
  });

  if (icon && new URL(icon.url).protocol === "https:") {
    await copyBrandLogo({ iconUrl: icon.url, organizationId, pageRunId: runId });
  }

  revalidateCourseContent(sitePageTags(organizationId));
}
