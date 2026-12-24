import "server-only";
import { finishBrandClaim, finishProvenClaim } from "@zoonk/core/brands/pages/claim";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { finishSchema } from "./claim-fields";

/** Takes the page for whoever proved it, and answers with where their dashboard opens. */
export async function finishClaim(input: unknown) {
  const parsed = finishSchema.safeParse(input);
  const site = await getRequestSite();

  if (!parsed.success || !site || (parsed.data.proof && !isUuid(parsed.data.proof.id))) {
    await logRefusedInput("finishClaim", parsed.error);
    return { status: "refused" as const };
  }

  const { organizationId } = site;
  const { language, proof, slug } = parsed.data;

  const result = proof
    ? await finishBrandClaim({ ...proof, organizationId })
    : await finishProvenClaim({ organizationId, slug });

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
  const locale = getSupportedLocaleFromLanguage(language);

  // A sign-in belongs to one address, so a page that just moved to its short one passes through
  // sign-in, which knows this browser and goes straight on.
  const isMoved = result.slug !== site.slug;

  return {
    status: "claimed" as const,
    url: siteUrl({
      path: isMoved ? getLoginPath({ locale, next: path }) : path,
      slug: result.slug,
    }),
  };
}

export type FinishedClaim = Awaited<ReturnType<typeof finishClaim>>;
