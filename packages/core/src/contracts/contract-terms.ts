import { type ContractProduct } from "@zoonk/db";
import { isFileInFolder } from "@zoonk/utils/user-blobs";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** The plans each product sells. A plan's name says its product, so no two products share one. */
export const CONTRACT_PLANS = {
  brands: ["company"],
  schools: ["school", "schoolAndLessons"],
  teams: ["teams"],
} as const satisfies Record<ContractProduct, readonly string[]>;

export type ContractPlan<Product extends ContractProduct = ContractProduct> =
  (typeof CONTRACT_PLANS)[Product][number];

export const PAY_WAYS = [
  "bankTransfer",
  "purchaseOrder",
  "check",
  "boleto",
  "pix",
  "other",
] as const;

export type PayWay = (typeof PAY_WAYS)[number];

const HALF_A_YEAR = 6;

/** How many months between payments. Without one it's paid at once. */
export const PAY_EVERY_MONTHS = [1, 3, HALF_A_YEAR] as const;

const MAX_NAME = 200;
const MAX_NOTES = 5000;
const MAX_PEOPLE = 10_000_000;
const MAX_YEARS = 10;

const text = (max: number) => z.string().trim().min(1).max(max).nullable();

export const CONTRACT_FOLDER = "contracts/";

export const contractFileSchema = z.strictObject({
  fileName: text(MAX_NAME),
  fileUrl: z
    .string()
    .refine((pathname) => isFileInFolder({ folder: CONTRACT_FOLDER, pathname }))
    .nullable()
    .describe("Where it is in our private storage"),
});

/** What can be added or corrected any day, since it changes no plan. */
export const contractFactsSchema = z.strictObject({
  contactEmail: z.email().nullable(),
  contactName: text(MAX_NAME),
  contactPhone: text(MAX_NAME),
  contactRole: text(MAX_NAME),
  ...contractFileSchema.shape,
  notes: text(MAX_NOTES),
  orderNumber: text(MAX_NAME),
});

export type ContractFacts = z.output<typeof contractFactsSchema>;

const priceSchema = z.strictObject({
  amount: z.int().positive().describe("In the currency's smallest unit"),
  currency: z.string().regex(/^[A-Z]{3}$/u),
  payEveryMonths: z.literal(PAY_EVERY_MONTHS).nullable(),
  payHow: z.enum(PAY_WAYS),
  unit: z.enum(["everyone", "personMonth"]),
});

export type ContractPrice = z.output<typeof priceSchema>;

/** Inside the price only up to an amount: with none, heavy use would be ours to pay. */
const aiSchema = z
  .strictObject({
    inside: z.boolean(),
    upTo: z.int().positive().nullable().describe("Each month, in the currency's smallest unit"),
  })
  .refine(({ inside, upTo }) => inside === (upTo !== null), { path: ["upTo"] });

/** Days are the customer's own, and both the first and the last count. */
export const contractTermsSchema = z
  .strictObject({
    ai: aiSchema.nullable().default(null).describe("Null for a product whose AI isn't sold apart"),
    endsOn: z.iso.date(),
    people: z.int().positive().max(MAX_PEOPLE),
    plan: z.string(),
    price: priceSchema.nullable().describe("Null for a trial"),
    startsOn: z.iso.date(),
  })
  .refine(({ endsOn, startsOn }) => endsOn >= startsOn, { path: ["endsOn"] })
  .refine(
    ({ endsOn, startsOn }) =>
      new Date(endsOn).getUTCFullYear() - new Date(startsOn).getUTCFullYear() <= MAX_YEARS,
    { path: ["endsOn"] },
  );

export type ContractTerms = z.output<typeof contractTermsSchema>;

export const contractInputSchema = z.strictObject({
  coveredIds: z.array(uuidSchema()).describe("Which of theirs it covers. Empty means all"),
  facts: contractFactsSchema,
  /** The request it answers, when they asked to talk first. */
  requestId: uuidSchema().nullable(),
  /** The plans staff were told would stop. A plan nobody told them about refuses this one. */
  stops: z.array(uuidSchema()),
  terms: contractTermsSchema,
});

export type ContractInput = z.output<typeof contractInputSchema>;
