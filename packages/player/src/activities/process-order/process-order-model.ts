import { seededShuffle } from "@zoonk/utils/seeded-random";

export function shuffleSteps<TStep extends { id: string }>(
  steps: readonly TStep[],
  seedText: string,
): TStep[] {
  const shuffled = seededShuffle(steps, seedText);
  const isInOrder = shuffled.every((step, index) => step.id === steps[index]?.id);

  return isInOrder ? [...shuffled.slice(1), ...shuffled.slice(0, 1)] : shuffled;
}
