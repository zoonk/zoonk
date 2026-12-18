import { type Situation, type SituationRecord } from "../steps/contract/simulation-content";
import { type PendingRecord, type SituationRunContext, seededPending } from "./situation-run";
import { isOnSteps } from "./situation-shape-parts";

export type CarriedWorld = {
  pending: readonly PendingRecord[];
  values: Readonly<Record<string, number>>;
};

function carriedRecord(
  record: SituationRecord,
  pending: readonly PendingRecord[],
): PendingRecord[] {
  const { carry } = record;
  const entries = pending.filter((item) => item.record === record.id);
  const [entry] = entries;

  const fits =
    carry !== undefined &&
    entry !== undefined &&
    entries.length === 1 &&
    entry.amount >= carry.amount.min &&
    entry.amount <= carry.amount.max &&
    isOnSteps(entry.amount, carry.amount) &&
    entry.remaining >= 1 &&
    entry.remaining <= carry.maxRemaining &&
    entry.remaining <= entry.count &&
    entry.count <= record.maxCount;

  return fits ? [{ ...entry }] : [];
}

/**
 * What a situation starts from in the learner's world. Only declared, stepped values and records
 * cross over, so every start is one the validator proved; anything else takes the seed, and a
 * record the world no longer runs stays off.
 */
export function carriedContext(
  situation: Situation,
  world: CarriedWorld | undefined,
): Pick<SituationRunContext, "pending" | "starts"> {
  if (!world) {
    return {};
  }

  const starts = Object.fromEntries(
    situation.quantities.flatMap((quantity) => {
      const value = world.values[quantity.id];
      const { carry } = quantity;

      const fits =
        carry !== undefined &&
        value !== undefined &&
        value >= carry.min &&
        value <= carry.max &&
        isOnSteps(value, carry);

      return fits ? [[quantity.id, value]] : [];
    }),
  );

  const seeds = seededPending(situation);

  const pending = situation.records.flatMap((record) =>
    record.carry
      ? carriedRecord(record, world.pending)
      : seeds.filter((item) => item.record === record.id),
  );

  return { pending, starts };
}
