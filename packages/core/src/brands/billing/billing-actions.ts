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

/** Straight to Stripe's page, or done at once for a canceled plan whose month still runs. */
export const subscribeCompany = defineBillingAction("subscribe");

/** Keeps the month that's paid, and subscribing again undoes it until then. */
export const cancelCompanyPlan = defineBillingAction("cancel");

/** The card, the billing details and every invoice, on Stripe's own page. */
export const openBillingPortal = defineBillingAction("openPortal");
