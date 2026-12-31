import { MAX_ENERGY } from "@zoonk/core/progress/energy";

const NO_ENERGY_CLASS = "bg-surface-3";

/** One for every tenth, so a few weeks of study show as a slope. */
const TENTH_CLASSES = [
  "bg-energy/10",
  "bg-energy/18",
  "bg-energy/25",
  "bg-energy/32",
  "bg-energy/40",
  "bg-energy/48",
  "bg-energy/55",
  "bg-energy/62",
  "bg-energy/70",
  "bg-energy/78",
] as const;

/** A full day's alone, so it stands out from the days close to it. */
const FULL_CLASS = "bg-energy";

export const ENERGY_LEGEND_CLASSES = [
  "bg-energy/10",
  "bg-energy/32",
  "bg-energy/48",
  "bg-energy/70",
  FULL_CLASS,
] as const satisfies readonly (typeof FULL_CLASS | (typeof TENTH_CLASSES)[number])[];

/** A day before the learner's first activity has no Energy, which isn't the same as an empty battery. */
export function getEnergyShadeClass(energy: number | null): string {
  if (energy === null) {
    return NO_ENERGY_CLASS;
  }

  return TENTH_CLASSES[Math.floor((energy / MAX_ENERGY) * TENTH_CLASSES.length)] ?? FULL_CLASS;
}
