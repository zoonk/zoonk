import { listAsks } from "../../../requirements/list-asks";
import { type ReadLaw } from "../law-reader";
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
  law: (ReadLaw & { ours: ReadonlyMap<string, OurTraining> }) | null;
  training: { editions: readonly unknown[]; policyHash: string | null };
}): boolean {
  if (!law) {
    // Nobody teaches a document people only sign.
    return editions.length > 0 || policyHash === null;
  }

  const { card, ours, reader } = law;
  // The company's own copy is its lessons on a screen too, wherever ours wouldn't be offered.
  const isOnScreen = editions.length > 0 || getWayHere(card, { ours, reader }) === "here";

  return !isOnScreen || listAsks(card, reader).some(({ by }) => by === "person");
}
