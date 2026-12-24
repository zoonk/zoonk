"use server";

import {
  beginBrandClaim,
  finishBrandClaim,
  finishProvenClaim,
} from "@zoonk/core/brands/pages/claim";
import { describeBrandPage } from "@zoonk/core/brands/pages/describe-page";
import { resumeBrandPage } from "@zoonk/core/brands/pages/resume-page";
import { checkSiteAddress } from "@zoonk/core/brands/pages/site-address";
import { startPages } from "@zoonk/core/brands/pages/start-pages";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { type SiteSearchResults, searchSite } from "@zoonk/core/brands/sites/site-content";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { LOCALE_HEADER } from "@zoonk/learner-web/i18n/routing";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { isBotGuest } from "@zoonk/learner-web/lib/bot/is-bot-guest";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { SUPPORTED_LOCALES, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { headers } from "next/headers";
import { z } from "zod";
import { CLAIM_METHODS } from "./claim-methods";

const MAX_WORDS = 2000;
const MAX_FILES = 5;
const MAX_FIELD = 320;

const descriptionSchema = z.object({
  sourceIds: z.array(uuidSchema()).max(MAX_FILES),
  words: z.string().max(MAX_WORDS),
});

/** Writes the page of a site we couldn't read from what its company says about itself. */
export async function describePageAction(input: unknown) {
  const parsed = descriptionSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("describePageAction", parsed.error);
    return { status: "invalid" as const };
  }

  if (await isBotGuest()) {
    return { status: "limited" as const };
  }

  const result = await describeBrandPage(parsed.data);

  if (result.status !== "accepted") {
    return { status: result.status };
  }

  await startPages([result.job]);
  return { status: "accepted" as const };
}

/** Starts a page's writing again when its first start was lost; one still being written goes on. */
export async function resumePageAction() {
  if (!(await isBotGuest())) {
    await resumeBrandPage();
  }
}

const claimSchema = z.object({
  email: z.string().max(MAX_FIELD).optional(),
  method: z.enum(CLAIM_METHODS),
  slug: z.string().trim().toLowerCase().max(MAX_FIELD),
});

/**
 * The company is always the one whose page this is, never one the browser names. Someone with no
 * account is mailed a code too, so a bot is turned away first.
 */
export async function beginClaimAction(input: unknown) {
  const parsed = claimSchema.safeParse(input);
  const site = await getRequestSite();

  if (!parsed.success || !site) {
    await logRefusedInput("beginClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  if (parsed.data.method === "email" && (await isBotGuest())) {
    return { status: "failed" as const };
  }

  const result = await beginBrandClaim({ ...parsed.data, organizationId: site.organizationId });

  return result.status === "yours"
    ? { status: "yours" as const, url: siteUrl({ path: DASHBOARD_PATHS.home, slug: site.slug }) }
    : result;
}

/** An action has no language in its address, but the proxy names the one of the page it's sent from. */
async function getPageLocale() {
  const request = await headers();
  return getSupportedLocaleFromLanguage(request.get(LOCALE_HEADER) ?? "");
}

type Finished = Awaited<ReturnType<typeof finishBrandClaim | typeof finishProvenClaim>>;
type ClaimedSite = NonNullable<Awaited<ReturnType<typeof getRequestSite>>>;

/** Where the person goes once the page is theirs, or what stopped it. */
async function toClaimAnswer({ result, site }: { result: Finished; site: ClaimedSite }) {
  // Already finished, such as in another tab.
  if (result.status === "yours") {
    return {
      status: "claimed" as const,
      url: siteUrl({ path: DASHBOARD_PATHS.home, slug: site.slug }),
    };
  }

  if (result.status !== "claimed") {
    return { status: result.status };
  }

  // A page with nothing on it yet goes on being made where its owner already is.
  const path = site.state === "ready" ? DASHBOARD_PATHS.home : "/";

  // A sign-in belongs to one address, so a page that just moved to its short one passes through
  // sign-in, which knows this browser and goes straight on.
  const isMoved = result.slug !== site.slug;

  return {
    status: "claimed" as const,
    url: siteUrl({
      path: isMoved ? getLoginPath({ locale: await getPageLocale(), next: path }) : path,
      slug: result.slug,
    }),
  };
}

const proofSchema = claimSchema.extend({ id: uuidSchema(), token: z.string().max(MAX_FIELD) });

export async function finishClaimAction(input: unknown) {
  const parsed = proofSchema.safeParse(input);
  const site = await getRequestSite();

  if (!parsed.success || !site) {
    await logRefusedInput("finishClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  const result = await finishBrandClaim({ ...parsed.data, organizationId: site.organizationId });
  return toClaimAnswer({ result, site });
}

const slugSchema = claimSchema.shape.slug;

/** Takes the page for someone whose sign-in proved they're from the company. */
export async function finishProvenClaimAction(slug: Unchecked<string>) {
  const parsed = slugSchema.safeParse(slug);
  const site = await getRequestSite();

  if (!parsed.success || !site) {
    await logRefusedInput("finishProvenClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  const { organizationId } = site;
  const result = await finishProvenClaim({ organizationId, slug: parsed.data });
  return toClaimAnswer({ result, site });
}

/** Whether this page can have the address someone just typed, before they claim it or change it. */
export async function checkAddressAction(slug: Unchecked<string>) {
  const parsed = slugSchema.safeParse(slug);

  if (!parsed.success || (await isBotGuest())) {
    return "refused" as const;
  }

  return checkSiteAddress(parsed.data);
}

const searchSchema = z.object({
  language: z.enum(SUPPORTED_LOCALES),
  query: z.string().max(MAX_FIELD),
});

export async function searchSiteAction(input: unknown): Promise<SiteSearchResults | null> {
  const parsed = searchSchema.safeParse(input);
  const site = await getRequestSite();

  return parsed.success && site
    ? searchSite({ ...parsed.data, organizationId: site.organizationId })
    : null;
}
