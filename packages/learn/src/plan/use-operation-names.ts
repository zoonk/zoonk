"use client";

import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { useFormatter } from "next-intl";
import { useActivityName } from "./plan-activities";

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
