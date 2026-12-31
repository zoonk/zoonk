"use server";

import { listCompanyCourses } from "@zoonk/core/brands/lessons/company-courses";
import { beginBrandClaim } from "@zoonk/core/brands/pages/claim";
import { describeBrandPage } from "@zoonk/core/brands/pages/describe-page";
import { resumeBrandPage } from "@zoonk/core/brands/pages/resume-page";
import { checkSiteAddress } from "@zoonk/core/brands/pages/site-address";
import { startPages } from "@zoonk/core/brands/pages/start-pages";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { getVisitedSite } from "@zoonk/core/brands/sites/get-visited-site";
import { listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { isBotGuest } from "@zoonk/learner-web/lib/bot/is-bot-guest";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { claimSchema } from "./claim-fields";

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

/** Someone with no account is mailed a code too, so a bot is turned away first. */
export async function beginClaimAction(input: unknown) {
  const parsed = claimSchema.safeParse(input);
  const site = await getRequestTeamSite();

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

const slugSchema = z.string().trim().toLowerCase().max(MAX_FIELD);

/** Whether the owner's page can have the address they just typed, before it goes live or moves. */
export async function checkAddressAction(slug: Unchecked<string>) {
  const parsed = slugSchema.safeParse(slug);

  if (!parsed.success || (await isBotGuest())) {
    return "refused" as const;
  }

  return checkSiteAddress(parsed.data);
}

const languageSchema = z.enum(SUPPORTED_LOCALES);

/** All a search on a company's site looks through, once someone opens it. */
export async function readSearchedAction(language: Unchecked<SupportedLocale>) {
  const parsed = languageSchema.safeParse(language);
  const site = await getVisitedSite();

  if (!parsed.success || !site) {
    return null;
  }

  const place = { language: parsed.data, organizationId: site.organizationId };

  const [lessons, products] = await Promise.all([
    listCompanyCourses(place),
    listSiteProducts(place),
  ]);

  return { lessons, products };
}
