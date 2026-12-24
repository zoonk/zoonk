import "server-only";
import { z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { defineBrandAction } from "../approvals/define-brand-action";
import { pressBilling } from "./ask-billing";
import { type BillingPress } from "./billing-ask";

function defineBillingAction(ask: BillingPress["ask"]) {
  return defineBrandAction({
    input: z.strictObject({}),
    role: "owner",
    run: ({ organizationId, slug, userId }: BrandActor) =>
      pressBilling({ ask, organizationId, slug, userId }),
  });
}

/** Straight to Stripe's page. */
export const subscribeCompany = defineBillingAction("subscribe");

/**
 * Turns a canceled plan back on while its month runs. A press of its own, so a Subscribe button left
 * open since before the plan began never starts charging without Stripe's page.
 */
export const resumeCompanyPlan = defineBillingAction("resume");

/** Keeps the month that's paid, and resuming undoes it until then. */
export const cancelCompanyPlan = defineBillingAction("cancel");

/** The card, the billing details and every invoice, on Stripe's own page. */
export const openBillingPortal = defineBillingAction("openPortal");
