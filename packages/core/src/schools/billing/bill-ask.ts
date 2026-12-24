import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";

const ofSchool = { schoolId: uuidSchema() };

/** What the schools app asks the API about a school's bill, since only the API has Stripe's key. */
export const billAskSchema = z.discriminatedUnion("ask", [
  z.strictObject({ ...ofSchool, ask: z.enum(["cardPage", "read", "renewAgain", "stop", "sync"]) }),
  z.strictObject({ ...ofSchool, ask: z.literal("addLessons"), language: z.string() }),
  z.strictObject({
    ...ofSchool,
    ask: z.literal("checkout"),
    email: z.email(),
    language: z.string(),
    plan: z.enum(CONTRACT_PLANS.schools),
  }),
]);

export type BillAsk = z.infer<typeof billAskSchema>;

const billSchema = z.object({
  invoices: z.array(
    z.object({
      amountCents: z.number(),
      createdAt: z.string(),
      currency: z.string(),
      id: z.string(),
      status: z.enum(["due", "paid", "void"]),
      url: z.string().nullable(),
    }),
  ),
  /** The plan paid by card. Null when none runs. */
  running: z
    .object({
      amount: z.number(),
      currency: z.string(),
      /** Where the invoices go. */
      email: z.string().nullable(),
      /** The last bill waits, since the card refused it. */
      isFailing: z.boolean(),
      isTrial: z.boolean(),
      /** The last day of what was paid, when it stops. */
      lastDay: z.iso.date(),
      /** The next bill, if students were counted today. */
      next: z.object({ amount: z.number(), students: z.number() }),
      /** Null for the smallest bill. */
      perStudent: z.number().nullable(),
      /** The one it pays for. A trial has everything until it ends. */
      plan: z.enum(CONTRACT_PLANS.schools),
      /** The day it's paid again. */
      renewsOn: z.iso.date(),
      /** Asked to stop, so it isn't charged again. */
      stops: z.boolean(),
      students: z.number(),
      upgrade: z.object({ dueNow: z.number(), yearly: z.number() }).nullable(),
    })
    .nullable(),
  /** The first bill of a way to pay that takes days, such as a boleto, which opens the plan once it's paid. */
  waiting: z.object({ url: z.string() }).nullable(),
});

export type SchoolBill = z.infer<typeof billSchema>;

export const billAnswerSchema = z.object({
  bill: billSchema.optional(),
  problem: z.enum(["cardFailed", "hasPlan", "notYours", "otherWaits"]).optional(),
  url: z.string().optional(),
});

export type BillAnswer = z.infer<typeof billAnswerSchema>;
