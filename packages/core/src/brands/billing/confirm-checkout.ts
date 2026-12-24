import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { getBrandActor } from "../_utils/brand-actor";
import { askBilling } from "./ask-billing";

/** Throws when Stripe can't say. */
async function readUnsavedCheckout(): Promise<boolean> {
  "use cache: private";

  const actor = await getBrandActor({ role: "owner" });

  if (actor.status !== "ready") {
    return false;
  }

  const { organizationId } = actor;
  cacheTag(brandTeamTag(organizationId));

  const { isUnsaved } = await askBilling({ ask: "hasUnsavedCheckout", organizationId });
  return isUnsaved;
}

/**
 * Whether the company's owner paid and we haven't saved the plan yet. False when Stripe can't say:
 * the page then shows what we know, and subscribing asks again before anyone could pay twice.
 */
export async function isCheckoutUnsaved(): Promise<boolean> {
  const { data, error } = await safeAsync(readUnsavedCheckout);

  if (error) {
    logWarning("A company's last checkout couldn't be checked:", error);
  }

  return data ?? false;
}

/**
 * From the page that waits for it: true once nothing is left to save. Throws when Stripe can't say,
 * so the page asks again.
 */
export async function confirmCheckout(): Promise<boolean> {
  const actor = await getBrandActor({ role: "owner" });

  if (actor.status !== "ready") {
    return true;
  }

  const { isUnsaved } = await askBilling({
    ask: "confirmCheckout",
    organizationId: actor.organizationId,
  });

  if (isUnsaved) {
    return false;
  }

  revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  return true;
}
