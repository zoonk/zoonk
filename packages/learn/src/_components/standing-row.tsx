"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { CalendarCheckIcon, CalendarClockIcon, FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type StudySession } from "../session/session-types";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";
import { WeekDayRing } from "./week-row";

type WeekDay = StudySession["week"]["days"][number];

/** Where the learner stands against the plan; `first` is the plan's first day. */
export type Standing = "ahead" | "behind" | "first" | "onTrack";

const MARK = {
  ahead: CalendarCheckIcon,
  behind: CalendarClockIcon,
  first: FlagIcon,
  onTrack: CalendarCheckIcon,
} as const;

function isSameDay(left: Date, right: Date | null | undefined): boolean {
  return Boolean(right) && left.getTime() === right?.getTime();
}

/**
 * A week as seven small rings: a studied day full, today as far as its list is done with a dot
 * under it, a missed day dashed, a day outside the plan a dash. `markedDate` is a day that holds
 * something of its own, such as the week's Trickster: a dot in its ring.
 */
function WeekRings({
  className,
  days,
  localDate,
  markedDate,
}: {
  className?: string;
  days: readonly WeekDay[];
  localDate: Date;
  markedDate?: Date | null;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex shrink-0 items-center gap-1.5 pb-1.5", className)}
      data-slot="week-rings"
    >
      {days.map((day) => (
        <span className="relative flex" key={day.date.toISOString()}>
          <WeekDayRing day={day} localDate={localDate} size="key">
            {isSameDay(day.date, markedDate) && (
              <span className="bg-kind-mock size-1 rounded-full" data-slot="week-rings-mark" />
            )}
          </WeekDayRing>
          {day.isToday && (
            <span
              className="bg-foreground absolute top-full left-1/2 mt-0.75 size-0.75 -translate-x-1/2 rounded-full"
              data-slot="week-rings-today"
            />
          )}
        </span>
      ))}
    </span>
  );
}

/** Where the learner stands, as the row's mark: amber when behind. */
export function StandingMark({ standing = "onTrack" }: { standing?: Standing }) {
  const Mark = MARK[standing];

  return (
    <ListRowIcon className={cn(standing === "behind" && "text-warning-text")}>
      <Mark aria-hidden="true" />
    </ListRowIcon>
  );
}

/** The week at the row's end; a screen reader gets it as a count of the days studied. */
export function StandingRings({
  days,
  localDate,
  markedDate,
}: {
  days: readonly WeekDay[];
  localDate: Date;
  markedDate?: Date | null;
}) {
  const t = useExtracted();

  return (
    <>
      <WeekRings days={days} localDate={localDate} markedDate={markedDate} />
      <span className="sr-only">
        {t("{count, plural, one {# day studied this week} other {# days studied this week}}", {
          count: days.filter((day) => day.studied).length,
        })}
      </span>
    </>
  );
}

/**
 * Where the learner stands, as one row that opens the week: its mark, the standing as the row's
 * words (`children`: "Up to date", "Behind", "Day 1"), and the week's rings at its end.
 */
export function StandingRow({
  children,
  days,
  localDate,
  markedDate,
  standing,
  ...props
}: Omit<React.ComponentProps<typeof ListRowButton>, "chevron"> & {
  days: readonly WeekDay[];
  localDate: Date;
  markedDate?: Date | null;
  standing?: Standing;
}) {
  return (
    <ListRowButton data-standing={standing} {...props}>
      <ListRowLeading>
        <StandingMark standing={standing} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{children}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <StandingRings days={days} localDate={localDate} markedDate={markedDate} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowButton>
  );
}
