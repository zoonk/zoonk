import { type Situation } from "../steps/contract/simulation-content";
import { isOnSteps } from "./situation-shape-parts";

/**
 * The carried values a situation starts from: each quantity it carries takes the world's value when
 * that value is one of its declared steps; anything else falls back to the seed, so a direct arrival
 * or an old world always starts from a state the validator proved.
 */
export function carriedStarts(
  situation: Situation,
  carried: Readonly<Record<string, number>>,
): Record<string, number> {
  return Object.fromEntries(
    situation.quantities.flatMap((quantity) => {
      const value = carried[quantity.id];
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
}
