import { type TeamsProof } from "@zoonk/db";
import { type PlannedPerson } from "./planned";

/** Theirs from an earlier stay, and what they took somewhere else. What they did here since is in their works. */
export function toPlannedProofs(
  proofs: readonly TeamsProof[],
  { nowOf, personId }: { nowOf: ReadonlyMap<string, string>; personId: string },
): PlannedPerson["proofs"] {
  return proofs.flatMap((proof) => {
    const {
      doneOn,
      isEndGiven,
      lawGroup,
      source,
      trainingId,
      trainingVersion,
      validUntil,
      workId,
    } = proof;

    const isEarlier = nowOf.get(proof.personId) === personId;
    const isTheirs = isEarlier || (proof.personId === personId && !workId);
    const isOurs = source === "here" || source === "inPerson";
    const version = trainingVersion ?? undefined;

    return trainingId && isTheirs
      ? [{ doneOn, isEndGiven, isOurs, lawGroup, trainingId, validUntil, version }]
      : [];
  });
}
