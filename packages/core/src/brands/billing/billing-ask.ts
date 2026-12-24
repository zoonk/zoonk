import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const questionSchema = z.strictObject({
  ask: z.enum(["confirmCheckout", "hasUnsavedCheckout", "listInvoices", "reconcile"]),
  organizationId: uuidSchema(),
});

/** What an owner pressed on Billing. */
const pressSchema = z.strictObject({
  ask: z.enum(["cancel", "openPortal", "resume", "subscribe"]),
  organizationId: uuidSchema(),
  slug: z.string(),
  userId: uuidSchema(),
});

/** What the apps ask the API about a company's bill, since only the API needs Stripe for it. */
export const billingAskSchema = z.union([questionSchema, pressSchema]);

export type BillingQuestion = z.infer<typeof questionSchema>;
export type BillingPress = z.infer<typeof pressSchema>;

export const billingAnswerSchema = z.object({
  invoices: z
    .array(
      z.object({
        amountCents: z.number(),
        createdAt: z.string(),
        currency: z.string().default("usd"),
        id: z.string(),
        status: z.enum(["due", "paid", "void"]),
        url: z.string().nullable(),
      }),
    )
    .default([]),
  /** Paid at Stripe, and not saved here yet. */
  isUnsaved: z.boolean().default(false),
});

export type BillingAnswer = z.input<typeof billingAnswerSchema>;

export const billingPressAnswerSchema = z.union([
  z.object({
    problem: z.enum(["alreadySubscribed", "gone", "unavailable"]),
    status: z.literal("refused"),
  }),
  z.object({ returnTo: z.url().optional(), status: z.literal("done") }),
]);

export type BillingPressAnswer = z.infer<typeof billingPressAnswerSchema>;
