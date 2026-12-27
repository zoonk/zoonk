import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { SCHOOL_KIND } from "@zoonk/auth/stripe/company-events";
import { db, foundRow, sql } from "@zoonk/db";
import { ensureCompanyCustomer } from "../../brands/billing/_utils/company-customer";
import { findPlan } from "../../contracts/find-plans";
import { type HeldPlan } from "../../contracts/plan-days";
import { type SchoolPlanName } from "../plans/school-plan";
import { getSchoolsApp } from "../schools-app";
import { makePlanProduct, quoteSchool, toLine, toMetadata } from "./card-plan";
import { getFirstCharge } from "./first-charge";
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
 * Stripe's page for this plan by the month. The price is worked out here, from the school's own place and
 * students. Only a card pays it: a boleto would wait for somebody to pay it by hand every month, with the plan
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

  if (school.kind !== "school") {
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

  const [customer, quote] = await Promise.all([
    db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1 FROM organizations WHERE id = ${schoolId}::uuid FOR UPDATE`);
      return ensureCompanyCustomer(tx, { email, kind: SCHOOL_KIND, organizationId: schoolId });
    }),
    quoteSchool({ plan, schoolId }),
  ]);

  // Nobody to pay for yet.
  if (quote.students === 0) {
    return { problem: "notYours" };
  }

  const { price, quantity } = toLine(quote);
  const metadata = toMetadata({ organizationId: schoolId, plan, students: quote.students });

  const [product, latest] = await Promise.all([
    makePlanProduct({ customer, language, plan }),
    closeOpenCheckouts(customer),
  ]);

  const session = await stripeClient.checkout.sessions.create(
    {
      // The price is this country's already, so nobody converts it again.
      adaptive_pricing: { enabled: false },
      allowed_payment_method_types: ["card"],
      cancel_url: getPlanPage().toString(),
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [{ price_data: { ...price, product }, quantity }],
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
    { idempotencyKey: `school-checkout-${customer}-${latest}-${plan}-${quote.amount}` },
  );

  if (!session.url) {
    throw new Error(`Checkout ${session.id} has no page to open`);
  }

  return { url: session.url };
}
