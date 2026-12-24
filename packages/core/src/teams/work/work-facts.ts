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
  textHash: z.string().min(1),
});

const signedSheetSchema = z.strictObject({ at: z.iso.datetime(), fileUrl: z.url() });

export const signatureSchema = z.strictObject({
  policy: policySignatureSchema.optional(),
  sheet: signedSheetSchema.optional(),
});

type WorkSignature = z.output<typeof signatureSchema>;

export type WorkFacts = {
  /** "Not yet" can become "passed", and never the other way. */
  check?: { passed: boolean };
  confirmedById?: string;
  practiced?: true;
  signature?: WorkSignature;
  taught?: { at: string | null; by: string; on: Date };
  ticked?: true;
};

export const WORK_NEEDS = [
  "practice",
  "lessons",
  "check",
  "time",
  "signature",
  "inPerson",
  "signedSheet",
  "tick",
  "confirmation",
] as const;

export type WorkNeed = (typeof WORK_NEEDS)[number];
