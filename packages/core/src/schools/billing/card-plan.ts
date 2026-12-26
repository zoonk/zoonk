import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { SCHOOL_KIND } from "@zoonk/auth/stripe/company-events";
import { getTranslation } from "@zoonk/auth/translations/get-translations";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { countStudentsNow } from "../people/count-students";
import { type SchoolPlanName } from "../plans/school-plan";
import { type Quote, quoteYear } from "./quote";
import type Stripe from "stripe";

/** What Stripe keeps of a school's plan. Whose it is, is still read from the customer. */
const metadataSchema = z.object({
  kind: z.literal(SCHOOL_KIND),
  organizationId: uuidSchema(),
  plan: z.enum(CONTRACT_PLANS.schools),
  /** Counted on the day the year started. New ones are free until the next. */
  students: z.coerce.number().int().min(0),
});

export type CardPlan = z.output<typeof metadataSchema>;

export function toMetadata({
  organizationId,
  plan,
  students,
}: Omit<CardPlan, "kind">): Record<string, string> {
  return { kind: SCHOOL_KIND, organizationId, plan, students: String(students) };
}

/** Null for a subscription that isn't a school's. */
export function readCardPlan(object: { metadata: Stripe.Metadata | null }): CardPlan | null {
  return metadataSchema.safeParse(object.metadata).data ?? null;
}

/** From what our server knows: the school's place, and who studies there today unless they were counted. */
export async function quoteSchool({
  plan,
  schoolId,
  students,
}: {
  plan: SchoolPlanName;
  schoolId: string;
  students?: number;
}): Promise<Quote> {
  const { isPublic, place } = foundRow(
    await db.query.schools.findFirst({
      columns: { isPublic: true, place: true },
      where: { id: schoolId },
    }),
  );

  return quoteYear({
    isPublic,
    place,
    plan,
    students: students ?? (await countStudentsNow(schoolId)),
  });
}

/** One line on the invoice: students times one number, or the smallest bill. */
export function toLine({ amount, currency, perStudent, students }: Quote) {
  return {
    price: {
      currency,
      recurring: { interval: "year" as const },
      unit_amount: perStudent ?? amount,
    },
    quantity: perStudent === null ? 1 : students,
  };
}

/**
 * What the invoice calls the plan, in the language it's bought in. Ours and not Checkout's own, which Stripe
 * archives once it's paid, so the same line can be counted again every year.
 */
export async function makePlanProduct({
  customer,
  language,
  plan,
}: {
  customer: string;
  language: string;
  plan: SchoolPlanName;
}): Promise<string> {
  const t = await getTranslation(language);

  const { id } = await stripeClient.products.create(
    {
      description: t.schoolPlanBilled,
      name: plan === "school" ? t.schoolPlanName : t.schoolLessonsPlanName,
    },
    { idempotencyKey: `school-product-${customer}-${plan}-${language}` },
  );

  return id;
}
