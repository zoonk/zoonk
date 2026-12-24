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
      isTrial: z.boolean(),
      /** The next bill, if students were counted today. */
      next: z.object({ amount: z.number(), students: z.number() }),
      /** The last day to fix a card that fails. */
      payBy: z.string().nullable(),
      /** Null for the smallest bill. */
      perStudent: z.number().nullable(),
      renewsAt: z.string(),
      /** Asked to stop, so it isn't charged again. */
      stops: z.boolean(),
      students: z.number(),
      upgrade: z.object({ dueNow: z.number(), yearly: z.number() }).nullable(),
    })
    .nullable(),
});

export type SchoolBill = z.infer<typeof billSchema>;

export const billAnswerSchema = z.object({
  bill: billSchema.optional(),
  problem: z.enum(["cardFailed", "hasPlan", "notYours"]).optional(),
  url: z.string().optional(),
});

export type BillAnswer = z.infer<typeof billAnswerSchema>;
