import "server-only";
import { type TeamsProof } from "@zoonk/db";
import { toIsoDay } from "../required/_utils/today";

type Proof = Pick<TeamsProof, "code" | "correctsId" | "doneOn" | "id" | "source" | "title">;

/** One of the certificates somebody takes with them. Its code opens it for good. */
export type KeptCertificate = { code: string; doneOn: string; title: string };

/** Of somebody's proofs, the ones we have a certificate for, newest first. One that was corrected isn't there. */
export function toKeptCertificates(proofs: readonly Proof[]): KeptCertificate[] {
  const corrected = new Set(proofs.map(({ correctsId }) => correctsId));

  return proofs
    .filter(({ id, source }) => !corrected.has(id) && (source === "here" || source === "inPerson"))
    .toSorted((a, b) => Number(b.doneOn) - Number(a.doneOn))
    .map(({ code, doneOn, title }) => ({ code, doneOn: toIsoDay(doneOn), title }));
}
