"use client";

import { formatClock } from "@zoonk/learn/_utils/clock";
import { useTimeLeft } from "@zoonk/learn/_utils/use-time-left";
import { useExtracted } from "next-intl";

/** A test open until tonight or until Friday has no clock to race: it shows once the end is near. */
const SHOWN_FOR_MS = 7_200_000;

export function TestClock({
  deadline,
  onTimeUp,
}: {
  deadline: number | null;
  onTimeUp: () => void;
}) {
  const t = useExtracted();
  const left = useTimeLeft({ deadline, onTimeUp });

  return (
    deadline !== null &&
    left <= SHOWN_FOR_MS && (
      <p
        aria-label={t("Time left")}
        className="text-readout text-2xl leading-9"
        role="timer"
        suppressHydrationWarning
      >
        {formatClock(left)}
      </p>
    )
  );
}
