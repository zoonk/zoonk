import { type ProductHints } from "@zoonk/ai/tasks/research/source-research-plan";
import { chooseProductSites, toPageKindKey } from "@zoonk/core/library/products/product-proofs";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { reportFromWorkflow } from "../_shared/workflow-report";
import {
  findProductPagesStep,
  inspectProductSitesStep,
  isOwnersPageStep,
  judgeBrandPageStep,
} from "./steps/product-steps";

type FoundPages = Awaited<ReturnType<typeof findProductPagesStep>>;
export type Tie = NonNullable<ReturnType<typeof chooseProductSites>>;

/** At most this many pages are judged for one tie; a tie rarely needs more than two. */
const MAX_JUDGED_PAGES = 8;

/** Fetch the candidates, judge the brand pages a proof needs, and keep the first proven tie. */
async function tieSites({
  analytics,
  hints,
  officialDomains,
  pages,
}: {
  analytics: ResearchAnalytics;
  hints: ProductHints;
  officialDomains: string[];
  pages: FoundPages;
}): Promise<{ tie: Tie | null; unreachable: string[] }> {
  const productUrls = pages.productUrl ? [pages.productUrl] : [];

  if (productUrls.length === 0 && pages.makerUrls.length === 0) {
    return { tie: null, unreachable: [] };
  }

  const inspection = await inspectProductSitesStep({
    brandName: hints.brand,
    brandUrl: pages.brandUrl,
    makerUrls: pages.makerUrls,
    officialDomains,
    productName: hints.name,
    productUrls,
  }).catch(async (error: unknown) => {
    await reportFromWorkflow("Inspecting a product's sites failed", { error });
    return null;
  });

  if (!inspection) {
    return { tie: null, unreachable: [] };
  }

  const judged = inspection.pages.slice(0, MAX_JUDGED_PAGES);

  // A judgment that keeps failing only leaves its own proof unproven; another can still tie.
  // oxlint-disable-next-line zoonk/no-silent-catch -- An unjudged page is evidence missing, not a failed run.
  const kinds = await Promise.allSettled(
    judged.map(({ brand, page }) =>
      judgeBrandPageStep({ analytics, brand, page, product: hints.name }),
    ),
  );

  const pageKinds = Object.fromEntries(
    judged.flatMap(({ brand, page }, index) => {
      const kind = kinds[index];

      return kind?.status === "fulfilled"
        ? [[toPageKindKey({ brand, url: page.url }), kind.value]]
        : [];
    }),
  );

  return {
    tie: chooseProductSites({ inspection, kinds: pageKinds }),
    unreachable: inspection.unreachable,
  };
}

/** The first search, and at most two more when pages it found didn't answer. */
const MAX_SEARCHES = 3;

/**
 * A maker whose site refuses our crawler often answers on another of its sites (a regional site, a
 * developer portal), so a search that tied nothing for that reason runs again, told which hosts
 * refused and which pages showed no text.
 */
export async function findTiedPages({
  analytics,
  hints,
  officialDomains,
}: {
  analytics: ResearchAnalytics;
  hints: ProductHints;
  officialDomains: string[];
}): Promise<{ pages: FoundPages; tie: Tie } | null> {
  // The release is the learner's free text, so it never helps choose the product's official sites.
  const search = { analytics, hints: { ...hints, release: null }, officialDomains };
  const unreachable: string[] = [];

  for (let round = 0; round < MAX_SEARCHES; round += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each search is told what the previous one's pages refused.
    const pages = await findProductPagesStep({ ...search, unreachable: [...unreachable] });
    // oxlint-disable-next-line no-await-in-loop -- The next search depends on what these pages answered.
    const tried = await tieSites({ analytics, hints, officialDomains, pages });

    if (tried.tie) {
      return { pages, tie: tried.tie };
    }

    const fresh = tried.unreachable.filter((item) => !unreachable.includes(item));

    if (fresh.length === 0) {
      return null;
    }

    unreachable.push(...fresh);
  }

  return null;
}

/** Docs and releases on the brand's own domain count only as the brand's own pages about the product. */
export async function keepOwnersPages({
  analytics,
  hints,
  tie,
  urls,
}: {
  analytics: ResearchAnalytics;
  hints: ProductHints;
  tie: Tie;
  urls: (string | null)[];
}): Promise<(string | null)[]> {
  // A page whose judgment keeps failing is left out; it never costs the learner their product.
  // oxlint-disable-next-line zoonk/no-silent-catch -- An unjudged docs or releases page is only left unread.
  const kept = await Promise.allSettled(
    urls.map((url) =>
      url
        ? isOwnersPageStep({
            analytics,
            brand: tie.brand,
            product: hints.name,
            sites: tie.sites,
            url,
          })
        : Promise.resolve(false),
    ),
  );

  return urls.map((url, index) => {
    const result = kept[index];
    return result?.status === "fulfilled" && result.value ? url : null;
  });
}
