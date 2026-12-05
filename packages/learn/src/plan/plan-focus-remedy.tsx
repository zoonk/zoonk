"use client";

import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useFormatDuration } from "../_utils/time-format";
import { type PlanChangeOutcome } from "./plan-context";

export function UnchangedFocusText({ areas, unchanged }: { areas: string; unchanged: Unchanged }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const formatDate = useFormatIsoDate();

  if (unchanged.reason === "alreadyIn") {
    return t("Nothing changed. All {areas} lessons are already in your plan.", { areas });
  }

  if (unchanged.minutes !== null) {
    return t("Nothing changed. To fit more of {areas}, study {time} a day.", {
      areas,
      time: formatDuration(unchanged.minutes),
    });
  }

  return unchanged.date === null
    ? t("Nothing changed. To fit more of {areas}, study longer each day.", { areas })
    : t("Nothing changed. To fit more of {areas}, move your end date to {date}.", {
        areas,
        date: formatDate(unchanged.date, "sentence"),
      });
}

type Unchanged = Extract<PlanChangeOutcome, { status: "unchanged" }>;

export type Remedy =
  | { kind: "setDailyMinutes"; minutes: number }
  | { kind: "setTargetDate"; targetDate: string };

/** The change that fits more of the focus: the time or the date the note names, with the focus. */
export function toRemedy(unchanged: Unchanged | null): Remedy | null {
  if (unchanged?.reason !== "cantMove") {
    return null;
  }

  if (unchanged.minutes !== null) {
    return { kind: "setDailyMinutes", minutes: unchanged.minutes };
  }

  return unchanged.date === null ? null : { kind: "setTargetDate", targetDate: unchanged.date };
}

export function useRemedyLabel() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const formatDate = useFormatIsoDate();

  return (remedy: Remedy): string =>
    remedy.kind === "setDailyMinutes"
      ? t("Study {time} a day", { time: formatDuration(remedy.minutes) })
      : t("Move end date to {date}", { date: formatDate(remedy.targetDate, "sentence") });
}
