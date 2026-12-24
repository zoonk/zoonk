import { type TeamsProof } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toIsoDay } from "../../required/_utils/today";
import { signatureSchema } from "../../work/work-facts";
import { getProofFile } from "./proof-file";

const daySchema = z.iso.date();

/** One proof as whoever checks it reads it. It says how the person signed in, since that's what a record is worth. */
export const proofRecordSchema = z.object({
  code: z.string(),
  confirmedBy: z.string().nullable(),
  /** What was wrong in the record this one takes the place of. */
  corrected: z.string().nullable(),
  doneOn: daySchema,
  fileName: z.string().nullable(),
  hasFile: z.boolean(),
  id: uuidSchema(),
  language: z.string().nullable(),
  minimumMet: z.boolean().nullable(),
  minutes: z.int().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  passed: z.boolean().nullable(),
  signed: z.object({ how: z.enum(["drawn", "paper", "tap", "typed"]), on: daySchema }).nullable(),
  signedInWith: z.string().nullable(),
  source: z.enum(["here", "inPerson", "elsewhere", "beforeZoonk"]),
  startedOn: daySchema.nullable(),
  taught: z
    .object({ at: z.string().nullable(), by: z.string().nullable(), on: daySchema.nullable() })
    .nullable(),
  trainingVersion: z.int().nullable(),
  validUntil: daySchema.nullable(),
  withoutPractice: z.boolean(),
});

export type ProofRecord = z.output<typeof proofRecordSchema>;

function toDay(day: Date | null): string | null {
  return day && toIsoDay(day);
}

function readSigned({ signature }: Pick<TeamsProof, "signature">): ProofRecord["signed"] {
  const read = signatureSchema.safeParse(signature).data;

  if (read?.sheet) {
    return { how: "paper", on: toIsoDay(new Date(read.sheet.at)) };
  }

  return read?.policy ? { how: read.policy.how, on: toIsoDay(new Date(read.policy.at)) } : null;
}

export function toProofRecord(proof: TeamsProof): ProofRecord {
  const { plannedMinutes, result, taughtAt, taughtBy, taughtOn } = proof;

  return {
    ...proof,
    corrected: proof.why,
    doneOn: toIsoDay(proof.doneOn),
    hasFile: getProofFile(proof) !== null,
    minutes: plannedMinutes,
    name: proof.personName,
    number: proof.personNumber,
    passed: result && result === "passed",
    signed: readSigned(proof),
    startedOn: toDay(proof.startedOn),
    taught: taughtBy || taughtOn ? { at: taughtAt, by: taughtBy, on: toDay(taughtOn) } : null,
    validUntil: toDay(proof.validUntil),
  };
}
