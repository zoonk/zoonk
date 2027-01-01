"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { formatClockTime } from "@zoonk/utils/date-format";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment, useState } from "react";
import { type WeekHour } from "./to-evenings";

export { type WeekHour } from "./to-evenings";

type Taken = WeekHour & { child: string | null; childId: string | null; id: string };

const DAYS = 5;
/** When schools meet families. Whatever they have outside of it widens the week. */
const EARLIEST_HOUR = 7;
const LAST_HOUR = 20;
const SATURDAY = 6;

const isWeekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() % SATURDAY !== 0;

/** The next days somebody works, from one on. */
function listWorkDays(from: string): string[] {
  return Array.from({ length: DAYS + 2 }, (_, index) => addIsoDays({ day: from, days: index }))
    .filter((day) => isWeekday(day))
    .slice(0, DAYS);
}

/** Five days by the hour. An empty hour is pressed to offer it, and one with somebody in it opens. */
export function MeetingWeek({
  firstHour,
  from,
  meetings,
  onNext,
  onOpen,
  onPress,
  onPrevious,
  picked,
}: {
  /** When their classes are over. The hours before it are a press away. */
  firstHour: number;
  from: string;
  meetings: readonly Taken[];
  onNext: () => void;
  onOpen: (hour: WeekHour) => void;
  onPress: (hour: WeekHour) => void;
  /** Left out on the first week. */
  onPrevious?: () => void;
  picked: readonly WeekHour[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const days = listWorkDays(from);
  const shown = meetings.filter(({ day }) => days.includes(day));
  const [showsAll, setShowsAll] = useState(false);
  const first = Math.min(showsAll ? EARLIEST_HOUR : firstHour, ...shown.map(({ hour }) => hour));
  const last = Math.max(LAST_HOUR, ...shown.map(({ hour }) => hour));
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);

  const nameHour = (hour: number) =>
    // Evenings are always in it, so every hour says which half of the day it is.
    formatClockTime({ isWhole: true, locale, time: `${String(hour).padStart(2, "0")}:00` });

  return (
    <div className="flex max-w-5xl flex-col gap-2">
      <div className="flex items-center justify-end gap-1">
        <Button
          aria-label={t("Previous week")}
          disabled={!onPrevious}
          onClick={onPrevious}
          size="icon-lg"
          variant="ghost"
        >
          <ChevronLeftIcon aria-hidden="true" className="rtl:-scale-x-100" />
        </Button>
        <Button aria-label={t("Next week")} onClick={onNext} size="icon-lg" variant="ghost">
          <ChevronRightIcon aria-hidden="true" className="rtl:-scale-x-100" />
        </Button>
      </div>
      <div className="grid grid-cols-[3.75rem_repeat(5,minmax(0,1fr))] gap-1.5">
        <span />
        {days.map((day) => (
          <span className="pb-1 text-center text-sm font-medium text-balance" key={day}>
            {formatDate(day, "row", { weekday: true })}
          </span>
        ))}
        {hours.map((hour) => (
          <Fragment key={hour}>
            <span className="text-muted-foreground pt-1 font-mono text-xs">{nameHour(hour)}</span>
            {days.map((day) => {
              const here = shown.filter((one) => one.day === day && one.hour === hour);
              const taken = here.filter(({ childId }) => childId !== null);
              const isPicked = picked.some((one) => one.day === day && one.hour === hour);
              const when = `${formatDate(day, "row", { weekday: true })}, ${nameHour(hour)}`;

              const who = taken.flatMap(({ child }) => child ?? []).join(", ");

              return (
                <button
                  aria-label={[when, who].filter(Boolean).join(", ")}
                  aria-pressed={here.length > 0 ? undefined : isPicked}
                  className={cn(
                    "press focus-visible:ring-ring/50 flex min-h-13 min-w-0 flex-wrap items-center justify-center gap-1 rounded-lg p-1 outline-none focus-visible:ring-[3px]",
                    here.length > 0 && "bg-success/15",
                    here.length === 0 && !isPicked && "bg-muted/60 hover:bg-muted",
                    isPicked && "bg-foreground text-background picked:forced-fill",
                  )}
                  key={`${day}-${hour}`}
                  onClick={() => (here.length > 0 ? onOpen({ day, hour }) : onPress({ day, hour }))}
                  type="button"
                >
                  {(isPicked || (here.length > 0 && taken.length === 0)) && (
                    <CheckIcon
                      aria-hidden="true"
                      className={cn("size-4", !isPicked && "text-success-text")}
                    />
                  )}
                  {taken.map(({ child, childId, id }) => (
                    <PersonFace
                      isNamed
                      key={id}
                      person={{ id: childId ?? id, name: child ?? "" }}
                      size={28}
                    />
                  ))}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      {first > EARLIEST_HOUR && (
        <Button
          className="mt-4 self-start"
          onClick={() => setShowsAll(true)}
          size="lg"
          variant="outline"
        >
          {t({
            description: "[button] Shows the hours of a day before the ones a teacher can pick.",
            message: "Other hours",
          })}
        </Button>
      )}
    </div>
  );
}
