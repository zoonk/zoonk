import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

const MAX_DRAWING = 12_000;

/** Moves and lines alone, so it can be shown back as it came without carrying anything else. */
export const drawingSchema = z
  .string()
  .max(MAX_DRAWING)
  .regex(/^M\d{1,3} \d{1,3}(?: ?[ML]\d{1,3} \d{1,3})+$/u);

const policySignatureSchema = z.strictObject({
  at: z.iso.datetime(),
  /** As the path of an SVG 360 wide and 120 tall, whatever the screen. */
  drawing: drawingSchema.optional(),
  how: z.enum(["drawn", "tap", "typed"]),
  language: z.enum(SUPPORTED_LOCALES),
  name: z.string().trim().min(1),
  /** The hash of the company's own words, when they signed them said in another language. */
  of: z.string().min(1).optional(),
  /** What that instant was where the company is, kept as it was said then. */
  on: z.iso.date(),
  /** How they had logged in where they signed. Null: not known. */
  signedInWith: z.string().nullable(),
  textHash: z.string().min(1),
});

/** `cameOn` is the day we got its photo. Nobody says which day they signed it. */
const signedSheetSchema = z.strictObject({ cameOn: z.iso.date(), fileUrl: z.url() });

/** What the company wrote for its people about the course. They only say they read it. */
const wordsReadSchema = z.strictObject({
  /** The hash of the company's own words, when they read them said in another language. */
  of: z.string().min(1).optional(),
  on: z.iso.date(),
  textHash: z.string().min(1),
});

export const signatureSchema = z.strictObject({
  policy: policySignatureSchema.optional(),
  sheet: signedSheetSchema.optional(),
  words: wordsReadSchema.optional(),
});

type WorkSignature = z.output<typeof signatureSchema>;

export type WorkFacts = {
  /** "Not yet" can become "passed", and never the other way. */
  check?: { passed: boolean };
  confirmedById?: string;
  practiced?: true;
  signature?: WorkSignature;
  taught?: {
    at: string | null;
    by: string;
    /** Only where its law wants them on the certificate. */
    jobTitle?: string;
    minutes?: number;
    on: Date;
    qualification?: string;
  };
  ticked?: true;
};

export const WORK_NEEDS = [
  "practice",
  "lessons",
  "companyWords",
  "check",
  "time",
  "signature",
  "inPerson",
  "signedSheet",
  "tick",
  "confirmation",
] as const;

export type WorkNeed = (typeof WORK_NEEDS)[number];
