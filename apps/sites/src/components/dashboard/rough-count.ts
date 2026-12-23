import { useFormatter } from "next-intl";

/** A handful is easy to check by eye, so it's said as it is. */
const COUNTED_ONE_BY_ONE = 20;
const TENS = 10;

/** To its tens, then to its two leading digits. */
function toStep(count: number): number {
  return Math.max(TENS, TENS ** (Math.floor(Math.log10(count)) - 1));
}

/**
 * How many people have one problem. People say it in their own words and an AI groups them, so a few
 * land under the wrong one: past a handful, the number says about how many.
 */
export function toRoughCount(count: number): { isRough: boolean; shown: number } {
  if (count < COUNTED_ONE_BY_ONE) {
    return { isRough: false, shown: count };
  }

  const step = toStep(count);
  return { isRough: true, shown: Math.round(count / step) * step };
}

/** The same in a row, where there's room for a number alone. */
export function useRoughNumber(): (count: number) => string {
  const format = useFormatter();

  return (count) => {
    const { isRough, shown } = toRoughCount(count);
    return isRough ? `~${format.number(shown)}` : format.number(shown);
  };
}
