import "server-only";
import { SCHOOL_KIND } from "@zoonk/auth/stripe/company-events";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { countStudentsNow } from "../people/count-students";
import type Stripe from "stripe";

/** What Stripe keeps of a school's plan. Whose it is, is still read from the customer. */
const metadataSchema = z.object({
  kind: z.literal(SCHOOL_KIND),
  organizationId: uuidSchema(),
  plan: z.enum(CONTRACT_PLANS.schools),
  /** Counted on the day the month started. New ones are free until the next. */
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

/** Whom a month's bill counts, at this moment. A school with nobody in it yet pays for one, and brings the rest. */
export async function countBilled(schoolId: string): Promise<number> {
  return Math.max(1, await countStudentsNow(schoolId));
}
