"use client";

import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { OPENING_DATE } from "../_utils/opening-day";
import { isRollingCap, receivedAtOf, useOpeningDay } from "./comes-back-words";
import { type HelpLimit } from "./help-limit-notice";
import { type Allowance, AllowanceReadout } from "./limit-row";

/** When more comes back, as the readout beside what's left: "more on Dec 27", "more tomorrow". */
function useComesBackReadout(limit: HelpLimit | null): React.ReactNode {
  const t = useExtracted("limits");
  const formatDate = useFormatIsoDate();
  const rolling = limit && isRollingCap(limit);
  const opensOn = useOpeningDay(rolling ? limit.availableAt : null, receivedAtOf(limit));
  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>;

  if (!limit || limit.status !== "limitReached" || limit.tier === "guest") {
    return null;
  }

  if (!rolling || opensOn === "tomorrow") {
    return t.rich("more <strong>tomorrow</strong>", { strong });
  }

  if (opensOn === "today") {
    return t.rich("more <strong>later today</strong>", { strong });
  }

  if (!opensOn || opensOn === "open") {
    return null;
  }

  return t.rich("more on <strong>{day}</strong>", {
    day: formatDate(opensOn, "row", OPENING_DATE),
    strong,
  });
}

/**
 * The free lessons drawn where a learner plans around them: what's left of how many as the figure,
 * when more come back beside it, and a cell for each lesson.
 */
export function LessonAllowance({
  allowance,
  className,
  limit,
}: {
  allowance: Allowance;
  className?: string;
  /** The refusal once they're used up, which says when more come back. */
  limit: HelpLimit | null;
}) {
  const t = useExtracted("limits");
  const back = useComesBackReadout(limit);

  return (
    <AllowanceReadout
      allowance={allowance}
      back={back}
      className={className}
      left={t.rich("<strong>{left}</strong> of {total} left", {
        left: String(allowance.left),
        strong: (chunks) => <strong>{chunks}</strong>,
        total: String(allowance.total),
      })}
    />
  );
}
