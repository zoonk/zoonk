"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { useExtracted } from "next-intl";
import { useShortFocusName } from "./use-short-plan";

type NamedPhase = Pick<PlanPhaseView, "index" | "kind"> & {
  name: string | null;
  short?: PlanPhaseView["short"];
};

/** Site messages (`planPhases`), so a shared plan's public page names phases the same way. */
export function usePhaseName() {
  const t = useExtracted("planPhases");
  const focusName = useShortFocusName();

  return (phase: NamedPhase, { byPlace = false, mocksRequirePlus = false } = {}): string => {
    if (byPlace) {
      return t("Phase {number, number}", { number: phase.index + 1 });
    }

    if (phase.name) {
      return phase.name;
    }

    if (phase.short) {
      return focusName(phase.short.focus, { mocksRequirePlus });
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
      case "finalStretch":
        return t("Final stretch");
      case "afterExam":
        return t("After the exam");
      case "learn":
        return t("Phase {number, number}", { number: phase.index + 1 });
      default:
        return t("Phase {number, number}", { number: phase.index + 1 });
    }
  };
}
