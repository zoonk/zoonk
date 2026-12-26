import { type TeamsProof } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../../requirements/requirements";
import { signatureSchema } from "../../work/work-facts";
import { getProofFile } from "./proof-file";

const daySchema = z.iso.date();

export const proofRecordSchema = z.object({
  code: z.string(),
  confirmedBy: z.string().nullable(),
  corrected: z.string().nullable(),
  doneOn: daySchema,
  fileName: z.string().nullable(),
  hasFile: z.boolean(),
  id: uuidSchema(),
  jobTitle: z.string().nullable(),
  language: z.string().nullable(),
  minimumMet: z.boolean().nullable(),
  minutes: z.int().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  passed: z.boolean().nullable(),
  /** The day its photo came to us, whenever they signed it. */
  sheetCameOn: daySchema.nullable(),
  /** Nobody says the day of one on paper, which is of the class and of no text. */
  signed: z
    .object({
      how: z.enum(["drawn", "paper", "tap", "typed"]),
      on: daySchema.nullable(),
      textHash: z.string().nullable(),
    })
    .nullable(),
  signedInWith: z.string().nullable(),
  source: z.enum(["here", "inPerson", "elsewhere", "beforeZoonk"]),
  startedOn: daySchema.nullable(),
  taught: z
    .object({
      at: z.string().nullable(),
      by: z.string().nullable(),
      on: daySchema.nullable(),
      qualification: z.string().nullable(),
    })
    .nullable(),
  /** Of the words they were taught or signed, as the file has them. */
  textHashes: z.array(z.string()),
  /** Of the people its law names, whom the class was for, in the languages of the law's card. */
  trainedAs: z.record(z.string(), z.string()).nullable(),
  trainingVersion: z.int().nullable(),
  validUntil: daySchema.nullable(),
  withoutPractice: z.boolean(),
});

export type ProofRecord = z.output<typeof proofRecordSchema>;

function readSigned({
  signature,
}: Pick<TeamsProof, "signature">): Pick<ProofRecord, "sheetCameOn" | "signed"> {
  const { policy, sheet } = signatureSchema.safeParse(signature).data ?? {};

  if (sheet) {
    return { sheetCameOn: sheet.cameOn, signed: { how: "paper", on: null, textHash: null } };
  }

  return {
    sheetCameOn: null,
    signed: policy ? { how: policy.how, on: policy.on, textHash: policy.textHash } : null,
  };
}

function readTrainedAs({ cardId, lawGroup }: TeamsProof): ProofRecord["trainedAs"] {
  const card = cardId && lawGroup ? findLawCard(cardId) : null;
  return card?.groups.find(({ id }) => id === lawGroup)?.who ?? null;
}

export function toProofRecord(proof: TeamsProof): ProofRecord {
  const { plannedMinutes, result, taughtAt, taughtBy, taughtOn, taughtQualification } = proof;

  return {
    ...proof,
    ...readSigned(proof),
    corrected: proof.why,
    doneOn: toIsoDay(proof.doneOn),
    hasFile: getProofFile(proof) !== null,
    minutes: plannedMinutes,
    name: proof.personName,
    number: proof.personNumber,
    passed: result && result === "passed",
    startedOn: proof.startedOn && toIsoDay(proof.startedOn),
    taught:
      taughtBy || taughtOn
        ? {
            at: taughtAt,
            by: taughtBy,
            on: taughtOn && toIsoDay(taughtOn),
            qualification: taughtQualification,
          }
        : null,
    trainedAs: readTrainedAs(proof),
    validUntil: proof.validUntil && toIsoDay(proof.validUntil),
  };
}
