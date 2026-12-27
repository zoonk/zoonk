import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { SCHOOL_KIND } from "@zoonk/auth/stripe/company-events";
import { getTranslation } from "@zoonk/auth/translations/get-translations";
import { db, foundRow, sql } from "@zoonk/db";
import { ensureCompanyCustomer } from "../../brands/billing/_utils/company-customer";
import { findPlan } from "../../contracts/find-plans";
import { type HeldPlan } from "../../contracts/plan-days";
import { type SchoolPlanName } from "../plans/school-plan";
import { getSchoolsApp } from "../schools-app";
import { countBilled, toMetadata } from "./card-plan";
import { getFirstCharge } from "./first-charge";
import { getPriceCurrency } from "./prices";
import { quoteInStripe } from "./read-prices";
import { syncSchoolBill } from "./sync-card-plan";
import type Stripe from "stripe";

function getPlanPage(): URL {
  return new URL("/settings/contract", getSchoolsApp());
}

/** Reads what was paid before that page opens, since Stripe may tell us about it later. */
function getPaidUrl(schoolId: string): string {
  const url = new URL("/settings/contract/paid", getSchoolsApp());
  url.searchParams.set("school", schoolId);
  return url.toString();
}

/** Only one can be paid: what was open closes first, so two tabs never both charge. */
async function closeOpenCheckouts(customer: string): Promise<string> {
  const { data } = await stripeClient.checkout.sessions.list({ customer, limit: 1 });
  const [latest] = data;

  if (latest?.status === "open") {
    await stripeClient.checkout.sessions.expire(latest.id);
  }

  return latest?.id ?? "first";
}

function getFirstBill(
  trial: HeldPlan | null,
  timeZone: string,
): Stripe.Checkout.SessionCreateParams.SubscriptionData {
  const trialEndsAt = trial?.endsAt ?? null;
  const { waitsUntil } = getFirstCharge({ now: new Date(), timeZone, trialEndsAt });
  return waitsUntil ? { trial_end: Math.floor(waitsUntil.getTime() / 1000) } : {};
}

/**
 * Stripe's page for this plan by the month: its price there, in what the school's country pays, for the students we
 * count. Only a card pays it: a boleto would wait for somebody to pay it by hand every month, with the plan
 * unpaid until then.
 */
export async function openCheckout({
  email,
  language,
  plan,
  schoolId,
}: {
  email: string;
  language: string;
  plan: SchoolPlanName;
  schoolId: string;
}): Promise<{ problem: "hasPlan" | "notYours" } | { url: string }> {
  const school = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));

  if (school.kind === "network") {
    return { problem: "notYours" };
  }

  // Paid in another tab, before Stripe told us: a second checkout would charge twice.
  await syncSchoolBill(schoolId);

  const { current: now, next } = await findPlan({
    holder: { id: schoolId, lenderId: school.parentId },
    now: new Date(),
    product: "schools",
  });

  const isOwnTrial = now?.isTrial && now.provider === "zoonk" && now.referenceId === schoolId;

  // One agreed for later would only give the money back.
  if (next || (now && !isOwnTrial)) {
    return { problem: "hasPlan" };
  }

  const students = await countBilled(schoolId);

  const [customer, quote] = await Promise.all([
    db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1 FROM organizations WHERE id = ${schoolId}::uuid FOR UPDATE`);
      return ensureCompanyCustomer(tx, { email, kind: SCHOOL_KIND, organizationId: schoolId });
    }),
    quoteInStripe({ currency: getPriceCurrency(school.place), plan, students }),
  ]);

  const { amount, currency, priceId } = quote;
  const metadata = toMetadata({ organizationId: schoolId, plan, students });
  const [t, latest] = await Promise.all([getTranslation(language), closeOpenCheckouts(customer)]);

  const session = await stripeClient.checkout.sessions.create(
    {
      // The price is this country's already, so nobody converts it again.
      adaptive_pricing: { enabled: false },
      allowed_payment_method_types: ["card"],
      cancel_url: getPlanPage().toString(),
      currency,
      custom_text: { submit: { message: t.schoolPlanBilled } },
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [{ price: priceId, quantity: students }],
      metadata,
      mode: "subscription",
      subscription_data: {
        billing_mode: { type: "flexible" },
        metadata,
        ...getFirstBill(now, school.timeZone),
      },
      success_url: getPaidUrl(schoolId),
      tax_id_collection: { enabled: true },
    },
    { idempotencyKey: `school-checkout-${customer}-${latest}-${priceId}-${currency}-${amount}` },
  );

  if (!session.url) {
    throw new Error(`Checkout ${session.id} has no page to open`);
  }

  return { url: session.url };
}
