"use client";

import { MOCK_ABANDONMENT_DELAY_MS } from "@zoonk/core/exams/mocks/mock-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { formatClock } from "../_utils/clock";
import { useTimeLeft } from "../_utils/use-time-left";
import { useMockScreen } from "./mock-context";
import { useMockTitle } from "./mock-labels";
import { useMockPace } from "./mock-pace-context";

/** Answers stop at the deadline; grading still waits for the learner's click. */
export function useIsSectionExpired(deadline?: string): boolean {
  return useTimeLeft({ deadline }) === 0;
}

/** Never hands the sitting in. */
export function useRefreshPastMockDeadline({
  deadline,
  refresh,
}: {
  deadline?: string;
  refresh?: () => void;
}) {
  const refreshAfter = deadline ? new Date(deadline).getTime() + MOCK_ABANDONMENT_DELAY_MS : null;

  const readAgain = useEffectEvent(() => {
    if (
      refreshAfter !== null &&
      Date.now() > refreshAfter &&
      document.visibilityState === "visible"
    ) {
      refresh?.();
    }
  });

  useEffect(() => {
    if (refreshAfter === null || !refresh) {
      return;
    }

    const timer = setTimeout(() => readAgain(), Math.max(0, refreshAfter + 1 - Date.now()));
    window.addEventListener("focus", readAgain);
    document.addEventListener("visibilitychange", readAgain);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", readAgain);
      document.removeEventListener("visibilitychange", readAgain);
    };
  }, [refreshAfter, refresh]);
}

const CLOCK_CLASS = {
  aside: { box: "items-start", time: "text-2xl leading-8" },
  header: { box: "items-center", time: "text-2xl leading-9" },
} as const;

/** A timer isn't a live region, so it never reads every second. */
export function SectionClock({
  className,
  deadline,
  place,
}: {
  className?: string;
  deadline: string;
  place: keyof typeof CLOCK_CLASS;
}) {
  const t = useExtracted();
  const remaining = useTimeLeft({ deadline });
  const pace = useMockPace();

  const paceLine =
    pace &&
    {
      onPace: t({
        description:
          "Under a mock exam's countdown, in place of \"time left\": at this speed the learner finishes the section's questions in time. Lowercase, as short as the English.",
        message: "on pace",
      }),
      speedUp: t({
        description:
          "Under a mock exam's countdown, in place of \"time left\": the learner is answering too slowly to finish the section's questions in time and should answer faster. Lowercase, as short as the English.",
        message: "speed up",
      }),
    }[pace.verdict];

  return (
    <div className={cn("flex flex-col", CLOCK_CLASS[place].box, className)}>
      {/* The server renders the clock a moment before the browser takes over. */}
      <p
        aria-label={t("Time left")}
        className={cn("text-foreground text-readout", CLOCK_CLASS[place].time)}
        role="timer"
        suppressHydrationWarning
      >
        {formatClock(remaining)}
      </p>
      <p
        aria-hidden="true"
        className={cn(
          "text-muted-foreground text-2xs leading-3.5",
          pace?.verdict === "speedUp" && "text-warning-text font-medium",
        )}
        suppressHydrationWarning
      >
        {paceLine ?? t("time left")}
      </p>
      <p className="sr-only" role="status">
        {paceLine}
      </p>
    </div>
  );
}

export function ClockTitle({
  clockBeside = false,
  deadline,
}: {
  clockBeside?: boolean;
  deadline: string;
}) {
  const { runner } = useMockScreen();
  const title = useMockTitle();

  return (
    <div className="flex min-w-0 shrink flex-col items-center text-center">
      <h1
        className={cn(
          "sr-only",
          clockBeside &&
            "with-aside:not-sr-only with-aside:text-sm with-aside:leading-5 with-aside:font-medium with-aside:text-balance",
        )}
      >
        {title(runner.view)}
      </h1>
      <SectionClock
        className={cn(clockBeside && "with-aside:hidden")}
        deadline={deadline}
        place="header"
      />
    </div>
  );
}
