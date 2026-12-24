import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** What the apps ask the API about a company's bill, since only the API needs Stripe for it. */
export const billingAskSchema = z.strictObject({
  ask: z.enum(["confirmCheckout", "hasUnsavedCheckout", "listInvoices", "reconcile"]),
  organizationId: uuidSchema(),
});

export type BillingAsk = z.infer<typeof billingAskSchema>;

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
