"use server";

import { buildAcademy } from "@zoonk/core/brands/academy/build-academy";
import { goLive } from "@zoonk/core/brands/pages/go-live";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { LOCALE_HEADER } from "@zoonk/learner-web/i18n/routing";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { headers } from "next/headers";
import { z } from "zod";

const MAX_ADDRESS = 320;
const addressSchema = z.string().trim().toLowerCase().min(1).max(MAX_ADDRESS);

/** An action has no language in its address, but the proxy names the one of the page it's sent from. */
async function getPageLocale() {
  const request = await headers();
  return getSupportedLocaleFromLanguage(request.get(LOCALE_HEADER) ?? "");
}

/** Has the courses written, or written again when they couldn't be. */
export async function buildAcademyAction() {
  return buildAcademy();
}

/** Shows the academy to everyone, at the address its owner picked. */
export async function goLiveAction(address: Unchecked<string>) {
  const parsed = addressSchema.safeParse(address);
  const site = await getRequestTeamSite();

  if (!parsed.success || !site) {
    await logRefusedInput("goLiveAction", parsed.error);
    return { status: "refused" as const };
  }

  const result = await goLive({ slug: parsed.data });

  if (result.status !== "live") {
    // Someone else on the team went live or changed the page: the screen says to try again.
    return { status: result.status === "changed" ? ("failed" as const) : result.status };
  }

  const path = DASHBOARD_PATHS.home;

  // A sign-in belongs to one address, so a page that just moved to its short one passes through
  // sign-in, which knows this browser and goes straight on.
  const isMoved = result.slug !== site.slug;

  return {
    status: result.status,
    url: siteUrl({
      path: isMoved ? getLoginPath({ locale: await getPageLocale(), next: path }) : path,
      slug: result.slug,
    }),
  };
}
