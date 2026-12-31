import { type SeenTraining } from "./seen-training";

/** It's whole, and nobody could look at it since its rules or its lessons changed. */
export function waitsForCheck({ editions: [first], left }: SeenTraining): boolean {
  return left.isUnchecked && first?.isGoing === false && !left.isEmpty && left.unwritten === 0;
}
