"use client";

import { useExtracted } from "next-intl";
import { type Standing } from "../_components/standing-row";
import { usePlanStatusText } from "../plan/plan-status-label";
import { useTodayScreen } from "./today-context";

/** The plan's first day: every day before it this week is outside the plan. */
function useIsFirstDay(): boolean {
  const { today } = useTodayScreen();
  const { days } = today.session.week;
  const index = days.findIndex((day) => day.isToday);

  return index > 0 && days.slice(0, index).every((day) => day.kind === "beforeStart");
}

/**
 * Where the learner stands, as the standing row's mark and words. Behind says no count: after a
 * break the plan has absorbed it, and a number would read as a debt.
 */
export function useStanding(): { kind: Standing; title: string } | null {
  const t = useExtracted();
  const statusText = usePlanStatusText();
  const { today } = useTodayScreen();
  const firstDay = useIsFirstDay();
  const status = today.progress?.status ?? null;

  if (firstDay) {
    return { kind: "first", title: t("Day 1") };
  }

  if (!status) {
    return today.session.week.days.length > 0 ? { kind: "onTrack", title: t("This week") } : null;
  }

  switch (status.kind) {
    case "ahead":
      return { kind: "ahead", title: statusText(status) };
    case "behind":
      return { kind: "behind", title: t("Behind") };
    case "needsAdjusting":
    case "pastDate":
      return { kind: "behind", title: statusText(status) };
    case "challengesLeft":
    case "finished":
    case "onTrack":
      return { kind: "onTrack", title: statusText(status) };
    default:
      return { kind: "onTrack", title: statusText(status) };
  }
}
