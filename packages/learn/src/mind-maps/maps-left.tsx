"use client";

import { type EntitlementTier } from "@zoonk/core/entitlements/contract";
import { getUsageRule } from "@zoonk/core/entitlements/limits";
import { useExtracted } from "next-intl";
import { SHOWS_FROM } from "../_components/allowance-item";
import { type Allowance, AllowanceCells } from "../_components/limit-row";
import { type MindMapsLibrary } from "./use-mind-maps-library";

/** What's left of a free learner's maps, from three left: cells and the count beside them. */
export function useMapsLeft({
  library,
  tier,
}: {
  library: MindMapsLibrary;
  tier: EntitlementTier;
}) {
  const { eligible, startable, stop } = library.page.createOffer;
  const total = getUsageRule({ kind: "mindMap", tier }).day;

  if (
    tier !== "free" ||
    stop !== null ||
    !total ||
    startable >= eligible ||
    startable > SHOWS_FROM
  ) {
    return null;
  }

  return { left: startable, total };
}

export function MapsLeft({ allowance }: { allowance: Allowance }) {
  const t = useExtracted();

  return (
    <span className="flex items-center gap-3" data-slot="maps-left">
      <AllowanceCells allowance={allowance} />
      {t("{count, plural, one {# left today} other {# left today}}", { count: allowance.left })}
    </span>
  );
}
