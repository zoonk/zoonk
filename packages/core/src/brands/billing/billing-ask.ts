import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** What the apps ask the API about a company's bill, since only the API needs Stripe for it. */
export const billingAskSchema = z.discriminatedUnion("ask", [
  z.strictObject({
    ask: z.enum([
      "cancelTeamsPlan",
      "confirmCheckout",
      "endTeamsCard",
      "hasUnsavedCheckout",
      "listInvoices",
      "openTeamsPortal",
      "reconcile",
      "resumeTeamsPlan",
    ]),
    organizationId: uuidSchema(),
  }),
  z.strictObject({
    ask: z.literal("openTeamsCheckout"),
    email: z.email(),
    locale: z.string(),
    organizationId: uuidSchema(),
    /** The page of the company's that asked, to come back to. Its bill's when left out. */
    page: z.string().optional(),
    words: z.string(),
  }),
]);

export type BillingAsk = z.infer<typeof billingAskSchema>;

export const billingAnswerSchema = z.object({
  invoices: z
    .array(
      z.object({
        amountCents: z.number(),
        createdAt: z.string(),
        id: z.string(),
        periodId: z.string().nullable().default(null),
        status: z.enum(["due", "paid", "void"]),
        url: z.string().nullable(),
      }),
    )
    .default([]),
  /** Paid at Stripe, and not saved here yet. */
  isUnsaved: z.boolean().default(false),
  /** Stripe's page to open, for an ask that ends on one. */
  returnTo: z.string().nullable().default(null),
  status: z.enum(["done", "refused"]).default("done"),
});

export type BillingAnswer = z.input<typeof billingAnswerSchema>;
