"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { formatClock } from "../_utils/clock";
import { useTimeLeft } from "../_utils/use-time-left";

/** The time left in a task's header. A timer isn't a live region, so it never reads every second. */
export function ClockFace({
  isUrgent = false,
  line,
  ms,
}: {
  isUrgent?: boolean;
  /** In place of "time left". */
  line?: string | null;
  ms: number;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-center">
      {/* The server renders the clock a moment before the browser takes over. */}
      <p
        aria-label={t("Time left")}
        className="text-foreground text-readout text-2xl leading-9"
        role="timer"
        suppressHydrationWarning
      >
        {formatClock(ms)}
      </p>
      <p
        aria-hidden="true"
        className={cn(
          "text-muted-foreground text-2xs leading-3.5",
          isUrgent && "text-warning-text font-medium",
        )}
      >
        {line ?? t("time left")}
      </p>
    </div>
  );
}

export function TaskClock({
  deadline,
  ...face
}: Omit<React.ComponentProps<typeof ClockFace>, "ms"> & { deadline: number | string }) {
  return <ClockFace ms={useTimeLeft({ deadline })} {...face} />;
}
