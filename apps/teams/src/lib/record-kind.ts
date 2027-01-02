import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";

/** A document people read and sign has no lessons, though it's done here like a course. */
export function isOnlySigned({
  signed,
  source,
  textHashes,
}: Pick<ProofRecord, "signed" | "source" | "textHashes">): boolean {
  return (
    source === "here" &&
    Boolean(signed?.textHash) &&
    textHashes.every((hash) => hash === signed?.textHash)
  );
}
