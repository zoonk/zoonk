import "server-only";
import { type TeamsProof } from "@zoonk/db";

type Proof = Pick<TeamsProof, "code" | "correctsId" | "doneOn" | "id" | "source">;

/** The codes of the proofs we have a certificate for, newest first. One that was corrected isn't there. */
export function listKeptCodes(proofs: readonly Proof[]): string[] {
  const corrected = new Set(proofs.map(({ correctsId }) => correctsId));

  return proofs
    .filter(({ id, source }) => !corrected.has(id) && (source === "here" || source === "inPerson"))
    .toSorted((a, b) => Number(b.doneOn) - Number(a.doneOn))
    .map(({ code }) => code);
}
