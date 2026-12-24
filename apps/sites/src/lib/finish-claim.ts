import "server-only";
import { finishBrandClaim, finishProvenClaim } from "@zoonk/core/brands/pages/claim";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { isUuid } from "@zoonk/utils/uuid";
import { finishSchema } from "./claim-fields";

/** Takes the page for whoever proved it, and answers with where its setup goes on. */
export async function finishClaim(input: unknown) {
  const parsed = finishSchema.safeParse(input);
  const site = await getRequestTeamSite();

  if (!parsed.success || !site || (parsed.data.proof && !isUuid(parsed.data.proof.id))) {
    await logRefusedInput("finishClaim", parsed.error);
    return { status: "refused" as const };
  }

  const { organizationId, slug } = site;
  const { corrections, proof } = parsed.data;

  const { status } = proof
    ? await finishBrandClaim({ ...proof, corrections, organizationId })
    : await finishProvenClaim({ corrections, organizationId });

  // Or already theirs, such as finished in another tab.
  return status === "claimed" || status === "yours"
    ? { status: "claimed" as const, url: siteUrl({ path: SETUP_PATH, slug }) }
    : { status };
}

export type FinishedClaim = Awaited<ReturnType<typeof finishClaim>>;
