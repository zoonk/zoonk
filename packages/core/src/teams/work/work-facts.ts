import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

const MAX_DRAWING = 12_000;

/** Every drawn signature is kept at this size, whatever the screen it was drawn on. */
export const SIGNATURE_BOX = { height: 120, width: 360 } as const;

/** Moves and lines alone, so it can be shown back as it came without carrying anything else. */
export const drawingSchema = z
  .string()
  .max(MAX_DRAWING)
  .regex(/^M\d{1,3} \d{1,3}(?: ?[ML]\d{1,3} \d{1,3})+$/u);

/** The company's policy, signed on the screen: the exact words are in `TeamsText`. */
const policySignatureSchema = z.strictObject({
  at: z.iso.datetime(),
  /** What a finger drew, as the path of an SVG that is `SIGNATURE_BOX` wide and tall. */
  drawing: drawingSchema.optional(),
  how: z.enum(["drawn", "tap", "typed"]),
  language: z.enum(SUPPORTED_LOCALES),
  name: z.string().trim().min(1),
  textHash: z.string().min(1),
});

/** A sheet signed by hand, whose photo is in our private storage. */
const signedSheetSchema = z.strictObject({ at: z.iso.datetime(), fileUrl: z.url() });

/** What `TeamsWork.signature` and `TeamsProof.signature` hold. */
export const signatureSchema = z.strictObject({
  policy: policySignatureSchema.optional(),
  sheet: signedSheetSchema.optional(),
});

export type WorkSignature = z.output<typeof signatureSchema>;

/** What a part of something given says when it ends. A lesson says it on its own `TeamsOwnPart`. */
export type WorkFacts = {
  /** The last lesson of a course with a mark. "Not yet" can become "passed", and never the other way. */
  check?: { passed: boolean };
  /** Who said a task was done. */
  confirmedById?: string;
  /** They practiced, however it went. */
  practiced?: true;
  /** One of the two at a time: each is kept beside the other. */
  signature?: WorkSignature;
  /** The part, or the whole of it, that somebody taught in person. */
  taught?: { at: string | null; by: string; on: Date };
  /** They say it's done, or read what changed. */
  ticked?: true;
};

/** What a work still waits for, in the order somebody would do it. */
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
