import "server-only";
import { type TeamsProof } from "@zoonk/db";

type Proof = Pick<TeamsProof, "correctsId" | "doneOn" | "id" | "source">;

export function listKept<Kept extends Proof>(proofs: readonly Kept[]): Kept[] {
  const corrected = new Set(proofs.map(({ correctsId }) => correctsId));

  return proofs
    .filter(({ id, source }) => !corrected.has(id) && (source === "here" || source === "inPerson"))
    .toSorted((a, b) => Number(b.doneOn) - Number(a.doneOn));
}
