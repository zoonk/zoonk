"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { formatClockTime } from "@zoonk/utils/date-format";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { type WeekHour } from "./to-evenings";

export { type WeekHour } from "./to-evenings";

type Taken = WeekHour & { child: string | null; childId: string | null; id: string };

/**
 * A check on an hour picked just now, and a letter on one families were asked about: a check there would read as picked,
 * with no button to send it.
 */
function HourMark({ isOffered, isPicked }: { isOffered: boolean; isPicked: boolean }) {
  if (isPicked) {
    return <CheckIcon aria-hidden="true" className="size-4" />;
  }

  return isOffered && <MailIcon aria-hidden="true" className="text-success-text size-4" />;
}

/** The last one offered to families. Whatever they have after it widens the week. */
export const LAST_HOUR = 20;
const SATURDAY = 6;

const isWorkDay = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() % SATURDAY !== 0;

/** The days somebody works of the seven from one on, and any other they already meet a family on. */
function listDays({ from, meetings }: { from: string; meetings: readonly WeekHour[] }): string[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) =>
    addIsoDays({ day: from, days: index }),
  ).filter((day) => isWorkDay(day) || meetings.some((one) => one.day === day));
}

/** A week by the hour. An empty hour is pressed to offer it, and one with somebody in it opens. */
export function MeetingWeek({
  firstHour,
  from,
  hourNow,
  meetings,
  onNext,
  onOpen,
  onPress,
  onPrevious,
  picked,
  today,
}: {
  /** When their classes are over. */
  firstHour: number;
  from: string;
  /** It has begun, so nobody can be asked for it anymore. */
  hourNow: number;
  meetings: readonly Taken[];
  onNext: () => void;
  onOpen: (hour: WeekHour) => void;
  onPress: (hour: WeekHour) => void;
  /** Left out on the first week. */
  onPrevious?: () => void;
  picked: readonly WeekHour[];
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const days = listDays({ from, meetings });
  const shown = meetings.filter(({ day }) => days.includes(day));
  const first = Math.min(firstHour, ...shown.map(({ hour }) => hour));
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
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `3.75rem repeat(${days.length}, minmax(0, 1fr))` }}
      >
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

              const isOffered = here.length > 0 && taken.length === 0;

              const who = isOffered
                ? t({ description: "A time nobody took.", message: "Still free" })
                : taken.flatMap(({ child }) => child ?? []).join(", ");

              return (
                <button
                  aria-label={[when, who].filter(Boolean).join(", ")}
                  aria-pressed={here.length > 0 ? undefined : isPicked}
                  className={cn(
                    "press focus-visible:ring-ring/50 flex min-h-13 min-w-0 flex-wrap items-center justify-center gap-1 rounded-lg p-1 outline-none focus-visible:ring-[3px] disabled:opacity-40",
                    here.length > 0 && "bg-success/15",
                    here.length === 0 && !isPicked && "bg-muted/60 hover:bg-muted",
                    isPicked && "bg-foreground text-background picked:forced-fill",
                  )}
                  disabled={here.length === 0 && day === today && hour <= hourNow}
                  key={`${day}-${hour}`}
                  onClick={() => (here.length > 0 ? onOpen({ day, hour }) : onPress({ day, hour }))}
                  type="button"
                >
                  <HourMark isOffered={isOffered} isPicked={isPicked} />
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
    </div>
  );
}
