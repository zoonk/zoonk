import { type RequirementFacts, mayHoldFor } from "../../../requirements/applies-to";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type OurTraining } from "../our-trainings";
import { getWayHere } from "./way-taught";

/**
 * Whether a class in a room gives somebody anything of a training, so it's worth recording. Of a law's course
 * on a screen it gives nothing unless the law has a part only a person teaches: every lesson still has to be
 * done there.
 */
export function takesClass({
  law,
  training: { editions, policyHash },
}: {
  law: { card: LawCard; facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining> } | null;
  training: { editions: readonly unknown[]; policyHash: string | null };
}): boolean {
  if (!law) {
    // Nobody teaches a document people only sign.
    return editions.length > 0 || policyHash === null;
  }

  const { card, facts, ours } = law;
  // The company's own copy is its lessons on a screen too, wherever ours wouldn't be offered.
  const isOnScreen = editions.length > 0 || getWayHere(card, { facts, ours }) === "here";

  return (
    !isOnScreen || card.asks.some((line) => line.by === "person" && mayHoldFor(line.for, facts))
  );
}
