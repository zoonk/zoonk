"use client";

import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted, useFormatter } from "next-intl";
import { useLanguageFocusWords } from "../language-aim/language-focus-words";
import { useActivityName } from "./plan-activities";

export function useBalancedPractice() {
  const t = useExtracted("planPhases");
  const focus = useLanguageFocusWords();

  const practice = t({
    description: "[noun] Names the practice phase of the plan.",
    message: "Practice",
  });

  return [practice, focus.name("balanced")].join(FACT_SEPARATOR);
}

type AreaOperation = Extract<PathOperation, { areas: unknown }>;
type ActivityOperation = Extract<PathOperation, { kind: "restoreActivities" | "skipActivities" }>;

export function useAreaNames() {
  const format = useFormatter();

  return (operation: AreaOperation): string => {
    const parts = operation.kind === "focusAreas" ? (operation.parts ?? []) : [];

    return format.list(
      operation.areas.map((area) => parts.find((part) => part.area === area)?.name ?? area),
      { type: "conjunction" },
    );
  };
}

export function useActivityNames() {
  const format = useFormatter();
  const activityName = useActivityName();

  return (operation: ActivityOperation): string =>
    format.list(
      operation.activities.map((activity) => activityName(activity)),
      { type: "conjunction" },
    );
}
