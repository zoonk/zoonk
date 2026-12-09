"use client";

import { useExtracted } from "next-intl";
import { type PathPhaseView } from "../journey/path-phases";

type NamedPhase = Pick<PathPhaseView, "index" | "kind" | "name">;

/** Site messages (`planPhases`), so a shared plan's public page names phases the same way. */
export function usePhaseName() {
  const t = useExtracted("planPhases");

  return (phase: NamedPhase, { byPlace = false } = {}): string => {
    const byNumber = t("Phase {number, number}", { number: phase.index + 1 });

    if (byPlace) {
      return byNumber;
    }

    if (phase.name) {
      return phase.name;
    }

    switch (phase.kind) {
      case "foundations":
        return t("Foundations");
      case "gaps":
        return t("Fill the gaps");
      case "practice":
        return t({
          description: "[noun] Names the practice phase of the plan.",
          message: "Practice",
        });
      case "learn":
        return byNumber;
      default:
        return phase.kind satisfies never;
    }
  };
}
