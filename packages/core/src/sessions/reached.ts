import { calculateBeltLevel } from "@zoonk/utils/belt-level";
import { type z } from "zod";
import { type reachedSchema } from "./reached-schema";

const ENERGY_STEP = 10;

export type Reached = z.infer<typeof reachedSchema>;

export const NOTHING_REACHED: Reached = { energy: null, level: null };

type Change = { after: number; before: number };

function getLevelReached({ after, before }: Change): Reached["level"] {
  const from = calculateBeltLevel(before);
  const to = calculateBeltLevel(after);

  if (from.color === to.color && from.level === to.level) {
    return null;
  }

  return { brainPower: after, color: to.color, level: to.level };
}

function getEnergyReached({ after, before }: Change): Reached["energy"] {
  const step = Math.floor(after / ENERGY_STEP) * ENERGY_STEP;
  return step > before && step > 0 ? step : null;
}

/** Returns newly crossed belt levels and the highest crossed Energy tenth; decreases reach nothing. */
export function getReached({
  brainPower,
  energy,
}: {
  brainPower: Change;
  energy: Change;
}): Reached {
  return { energy: getEnergyReached(energy), level: getLevelReached(brainPower) };
}
