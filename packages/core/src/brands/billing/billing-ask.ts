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

/** The same, on the bill of a company of Teams. */
const teamsPressSchema = z.discriminatedUnion("ask", [
  z.strictObject({
    ask: z.enum(["cancelTeamsPlan", "endTeamsCard", "openTeamsPortal", "resumeTeamsPlan"]),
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

/** What the apps ask the API about a company's bill, since only the API needs Stripe for it. */
export const billingAskSchema = z.union([questionSchema, pressSchema, teamsPressSchema]);

export type BillingQuestion = z.infer<typeof questionSchema>;
export type BillingPress = z.infer<typeof pressSchema>;
export type TeamsBillingPress = z.infer<typeof teamsPressSchema>;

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
