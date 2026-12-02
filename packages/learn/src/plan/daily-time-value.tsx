"use client";

import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";
import { usePlanScreen } from "./plan-context";

function mono(chunks: React.ReactNode) {
  return <span className="font-mono tabular-nums">{chunks}</span>;
}

/**
 * The time a day in the "Daily study time" setting's words. Alone in that row the time is a value,
 * in the data face; anywhere else it says "a day". A phrase is in the words' face throughout.
 */
export function DailyTimeValue({ perDay = false }: { perDay?: boolean }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { plan } = usePlanScreen();
  const { shape } = plan.schedule;
  const weekdays = formatDuration(shape.weekdays);

  if (shape.weekend !== null) {
    return t("{weekdays} · {weekend} weekends", {
      weekdays,
      weekend: formatDuration(shape.weekend),
    });
  }

  return perDay ? t("{time} a day", { time: weekdays }) : mono(weekdays);
}
