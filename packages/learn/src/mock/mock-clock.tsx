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

/** A timer isn't a live region, so it never reads every second. */
function SectionClock({ deadline }: { deadline: string }) {
  const t = useExtracted();
  const remaining = useTimeLeft({ deadline });
  const pace = useMockPace();

  const paceLine =
    pace &&
    {
      onPace: t({
        description:
          "Under a mock exam's countdown, in place of \"time left\": at this speed the learner finishes the section's questions in time. Lowercase, as short as the English.",
        message: "on time",
      }),
      speedUp: t({
        description:
          "Under a mock exam's countdown, in place of \"time left\": the learner is answering too slowly to finish the section's questions in time and should answer faster. Lowercase, as short as the English.",
        message: "speed up",
      }),
    }[pace.verdict];

  return (
    <div className="flex flex-col items-center">
      {/* The server renders the clock a moment before the browser takes over. */}
      <p
        aria-label={t("Time left")}
        className="text-foreground text-readout text-2xl leading-9"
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
      >
        {paceLine ?? t("time left")}
      </p>
      <p className="sr-only" role="status">
        {paceLine}
      </p>
    </div>
  );
}

/** In the header at every width, so the clock stays in sight however far the question or the answer sheet scrolls. */
export function ClockTitle({ deadline }: { deadline: string }) {
  const { runner } = useMockScreen();
  const title = useMockTitle();

  return (
    <div className="flex min-w-0 shrink flex-col items-center text-center">
      <h1 className="sr-only">{title(runner.view)}</h1>
      <SectionClock deadline={deadline} />
    </div>
  );
}
