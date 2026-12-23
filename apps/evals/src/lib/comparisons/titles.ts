import { variantName } from "./labels";
import { type Comparison } from "./schemas";

export function comparisonTitle(manifest: Comparison["manifest"]): string {
  const { challenger, incumbent } = manifest.variants;

  return incumbent
    ? `${variantName(challenger)} vs ${variantName(incumbent)}`
    : `${variantName(challenger)}, read alone`;
}
