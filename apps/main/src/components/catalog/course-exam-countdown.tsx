"use client";

import { DaysLeft } from "@zoonk/learn/_components/days-left";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { useSyncExternalStore } from "react";

function unsubscribe() {
  return null;
}

function subscribe() {
  return unsubscribe;
}

/**
 * The course page is prerendered for as long as a day, so the browser counts the days left again from
 * its own clock, in the exam's zone; the page's own count stands until then. Once every day has
 * passed, the line goes.
 */
export function CourseExamCountdown({
  dates,
  days,
  daysLeft,
  estimated,
  timeZone,
}: {
  dates: string;
  days: readonly string[];
  daysLeft: number;
  estimated: boolean;
  timeZone: string;
}) {
  const today = useSyncExternalStore(
    subscribe,
    () => getIsoDay({ now: new Date(), timeZone }),
    () => null,
  );

  const next = today === null ? days[0] : days.find((day) => day >= today);

  if (!next) {
    return null;
  }

  return (
    <p className="text-muted-foreground mt-3 text-sm">
      <FactSegments
        extra={
          <DaysLeft
            days={today === null ? daysLeft : daysBetweenIsoDays({ from: today, to: next })}
            estimated={estimated}
          />
        }
        facts={[dates]}
      />
    </p>
  );
}
