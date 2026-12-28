"use client";

import { showTimeOfDay } from "@/lib/school-clock";
import { useLearnerClock } from "@zoonk/learn/_utils/learner-clock";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";

/** When something was last said, by the school's clock: the time today, and the day before that. */
export function LastMoment({ at, timeZone }: { at: string; timeZone: string }) {
  const locale = useAppLocale();
  const { now } = useLearnerClock();
  const isoDate = getIsoDay({ now: new Date(at), timeZone });
  const today = getIsoDay({ now, timeZone });

  return (
    <time dateTime={at}>
      {isoDate === today
        ? showTimeOfDay({ at, locale, timeZone })
        : formatIsoDate({ isoDate, locale, today })}
    </time>
  );
}
