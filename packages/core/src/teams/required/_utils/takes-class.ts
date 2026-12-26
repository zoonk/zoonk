import { listAsks } from "../../../requirements/list-asks";
import { type ReadLaw } from "../law-reader";
import { type OurTraining } from "../our-trainings";
import { getWayHere } from "./way-taught";

/** Whether its lessons are here to take, so a class is only the part a person teaches. */
export function isOnScreen({
  law: { card, ours, reader },
  training: { editions },
}: {
  law: ReadLaw & { ours: ReadonlyMap<string, OurTraining> };
  training: { editions: readonly unknown[] };
}): boolean {
  // The company's own copy is its lessons on a screen too, wherever ours wouldn't be offered.
  return editions.length > 0 || getWayHere(card, { ours, reader }) === "here";
}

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

  const isInRoom = !isOnScreen({ law, training: { editions } });
  return isInRoom || listAsks(law.card, law.reader).some(({ by }) => by === "person");
}
