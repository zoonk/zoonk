import { getOwnBrainPower } from "../session/block-brain-power";

/** A result reopened later has no completion: a win shows its prize, a loss nothing. */
export function getEarnedBrainPower({
  completion,
  prize,
  won,
}: {
  completion: Parameters<typeof getOwnBrainPower>[0] | null;
  prize: number;
  won: boolean;
}): number {
  if (completion) {
    return getOwnBrainPower(completion);
  }

  return won ? prize : 0;
}
