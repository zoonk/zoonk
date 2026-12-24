import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { SCHOOL_KIND } from "@zoonk/auth/stripe/company-events";
import { type School, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { ensureCompanyCustomer } from "../../brands/billing/_utils/company-customer";
import { findPlans } from "../../contracts/find-plans";
import { type HeldPlan } from "../../contracts/plan-days";
import { type SchoolPlanName } from "../plans/school-plan";
import { getSchoolsApp } from "../schools-app";
import { makePlanProduct, quoteSchool, toLine, toMetadata } from "./card-plan";
import { syncSchoolBill } from "./sync-card-plan";
import { dropWaiting } from "./waiting-plan";
import type Stripe from "stripe";

/** Stripe starts a trial's clock no closer than this. */
const SHORTEST_WAIT_MS = 2 * MS_PER_DAY;

function getPlanPage(): URL {
  return new URL("/settings/contract", getSchoolsApp());
}

/** Reads what was paid before that page opens, since Stripe may tell us about it later. */
function getPaidUrl(schoolId: string): string {
  const url = new URL("/settings/contract/paid", getSchoolsApp());
  url.searchParams.set("school", schoolId);
  return url.toString();
}

async function findPlanNow({ id: schoolId, parentId }: Pick<School, "id" | "parentId">) {
  const plans = await findPlans({
    holders: [{ id: schoolId, lenderId: parentId }],
    now: new Date(),
    product: "schools",
  });

  return plans.get(schoolId) ?? { current: null, next: null };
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

/** A trial goes on to its last day, and the first year is paid then. */
function getFirstBill(now: HeldPlan | null): Stripe.Checkout.SessionCreateParams.SubscriptionData {
  const endsAt = now?.isTrial ? now.endsAt : null;

  return endsAt && endsAt.getTime() - Date.now() > SHORTEST_WAIT_MS
    ? { trial_end: Math.floor(endsAt.getTime() / 1000) }
    : {};
}

/**
 * Stripe's page for a year of this plan. The price is worked out here, from the school's own place and
 * students, and which ways to pay it offers is Stripe's, by country.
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
  const school = await prisma.school.findUniqueOrThrow({ where: { id: schoolId } });

  if (school.kind !== "school") {
    return { problem: "notYours" };
  }

  // Paid in another tab, before Stripe told us: a second checkout would charge twice.
  await syncSchoolBill(schoolId);
  const { current: now, next } = await findPlanNow(school);
  const isOwnTrial = now?.isTrial && now.provider === "zoonk" && now.referenceId === schoolId;

  // One agreed for later would only give the money back.
  if (next || (now && !isOwnTrial)) {
    return { problem: "hasPlan" };
  }

  const [customer, quote] = await Promise.all([
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM organizations WHERE id = ${schoolId}::uuid FOR UPDATE`;
      return ensureCompanyCustomer(tx, { email, kind: SCHOOL_KIND, organizationId: schoolId });
    }),
    quoteSchool({ plan, schoolId }),
  ]);

  const { price, quantity } = toLine(quote);
  const metadata = toMetadata({ organizationId: schoolId, plan, students: quote.students });

  const [product, latest] = await Promise.all([
    makePlanProduct({ customer, language, plan }),
    closeOpenCheckouts(customer),
    dropWaiting(customer),
  ]);

  const session = await stripeClient.checkout.sessions.create(
    {
      // The price is this country's already, so nobody converts it again.
      adaptive_pricing: { enabled: false },
      cancel_url: getPlanPage().toString(),
      customer,
      customer_update: { address: "auto", name: "auto" },
      line_items: [{ price_data: { ...price, product }, quantity }],
      metadata,
      mode: "subscription",
      subscription_data: { billing_mode: { type: "flexible" }, metadata, ...getFirstBill(now) },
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
