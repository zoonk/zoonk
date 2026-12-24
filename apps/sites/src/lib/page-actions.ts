"use server";

import {
  beginBrandClaim,
  finishBrandClaim,
  finishProvenClaim,
} from "@zoonk/core/brands/pages/claim";
import { companyCorrectionsSchema } from "@zoonk/core/brands/pages/corrections-contract";
import { describeBrandPage } from "@zoonk/core/brands/pages/describe-page";
import { resumeBrandPage } from "@zoonk/core/brands/pages/resume-page";
import { checkSiteAddress } from "@zoonk/core/brands/pages/site-address";
import { startPages } from "@zoonk/core/brands/pages/start-pages";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestSite, getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { type SiteSearchResults, searchSite } from "@zoonk/core/brands/sites/site-content";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { isBotGuest } from "@zoonk/learner-web/lib/bot/is-bot-guest";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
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
});

/** The company is always the one whose address this is, live or not, never one the browser names. */
async function getClaimedCompany() {
  return (await getRequestSite()) ?? getRequestTeamSite();
}

/** Someone with no account is mailed a code too, so a bot is turned away first. */
export async function beginClaimAction(input: unknown) {
  const parsed = claimSchema.safeParse(input);
  const site = await getClaimedCompany();

  if (!parsed.success || !site) {
    await logRefusedInput("beginClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  if (parsed.data.method === "email" && (await isBotGuest())) {
    return { status: "failed" as const };
  }

  const result = await beginBrandClaim({ ...parsed.data, organizationId: site.organizationId });

  return result.status === "yours"
    ? { status: "yours" as const, url: siteUrl({ path: SETUP_PATH, slug: site.slug }) }
    : result;
}

type Finished = Awaited<ReturnType<typeof finishBrandClaim | typeof finishProvenClaim>>;

/** Where the person goes once the page is theirs, or already was, such as in another tab. */
function toClaimAnswer({ result, slug }: { result: Finished; slug: string }) {
  return result.status === "claimed" || result.status === "yours"
    ? { status: "claimed" as const, url: siteUrl({ path: SETUP_PATH, slug }) }
    : { status: result.status };
}

const correctedSchema = z.object({ corrections: companyCorrectionsSchema.nullable() });

const proofSchema = claimSchema.extend({
  ...correctedSchema.shape,
  id: uuidSchema(),
  token: z.string().max(MAX_FIELD),
});

export async function finishClaimAction(input: unknown) {
  const parsed = proofSchema.safeParse(input);
  const site = await getClaimedCompany();

  if (!parsed.success || !site) {
    await logRefusedInput("finishClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  const result = await finishBrandClaim({ ...parsed.data, organizationId: site.organizationId });
  return toClaimAnswer({ result, slug: site.slug });
}

/** Takes the page for someone whose sign-in proved they're from the company. */
export async function finishProvenClaimAction(input: unknown) {
  const parsed = correctedSchema.safeParse(input);
  const site = await getClaimedCompany();

  if (!parsed.success || !site) {
    await logRefusedInput("finishProvenClaimAction", parsed.error);
    return { status: "refused" as const };
  }

  const { organizationId, slug } = site;

  return toClaimAnswer({
    result: await finishProvenClaim({ ...parsed.data, organizationId }),
    slug,
  });
}

const slugSchema = z.string().trim().toLowerCase().max(MAX_FIELD);

/** Whether the owner's page can have the address they just typed, before it goes live or moves. */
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
