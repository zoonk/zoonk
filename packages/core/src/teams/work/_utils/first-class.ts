import { type TeamsProof } from "@zoonk/db";

type Taken = Pick<TeamsProof, "doneOn" | "lawGroup" | "trainingId">;

/** A class for another of the groups a law names doesn't answer it. One for nobody in particular does. */
export function isSameGroup(one: string | null, other: string | null): boolean {
  return one === null || other === null || one === other;
}

/**
 * Whether it was their first class of that law, which some laws ask for sooner or longer. `records` are theirs that
 * stand, from every time they were there, whoever taught them and whoever wrote until when they're good.
 */
export function isFirstClass(
  { doneOn, lawGroup, trainingId }: Taken,
  records: readonly Taken[],
): boolean {
  return !records.some(
    (record) =>
      record.trainingId === trainingId &&
      record.doneOn < doneOn &&
      isSameGroup(record.lawGroup, lawGroup),
  );
}
