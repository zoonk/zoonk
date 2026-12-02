"use client";

import { type ActivityCheckedProps } from "../activity-renderer";
import { TimelineGaps } from "./timeline-gaps";
import { useFormatYear } from "./use-format-year";

/** The time between the real dates, which the line draws and a check no longer writes under it. */
export function TimelineExplain({ content }: ActivityCheckedProps<"timeline">) {
  const { fields } = content;
  const formatYear = useFormatYear(fields.start);

  return <TimelineGaps anchors={fields.anchors} events={fields.events} formatYear={formatYear} />;
}
