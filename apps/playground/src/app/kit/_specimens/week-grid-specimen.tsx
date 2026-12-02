"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { type ChartPointDetail } from "@zoonk/ui/components/chart-inspector";
import {
  ContributionCalendar,
  ContributionCalendarContent,
  ContributionCalendarDay,
  ContributionCalendarGrid,
  ContributionCalendarLegend,
  ContributionCalendarLegendLabel,
  ContributionCalendarLegendSwatch,
  ContributionCalendarViewport,
  ContributionCalendarWeek,
} from "@zoonk/ui/components/contribution-calendar";
import {
  WeekGrid,
  WeekGridDay,
  WeekGridHead,
  WeekGridWeek,
  WeekGridWeeks,
} from "@zoonk/ui/components/week-grid";
import { DAY_MS } from "./specimen-dates";
import { SpecimenPage } from "./specimen-page";

const WEEK = 7;
const TODAY = Date.parse("2026-12-01T00:00:00Z");
const FIRST_MONDAY = Date.parse("2026-11-09T00:00:00Z");
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const QUARTER_WEEKS = 13;
const YEAR_WEEKS = 53;
const MINUTES_A_LEVEL = 12;
const LEVEL_COUNT = 5;
const MONTH_WEEKS = 4;
const QUARTER_START = FIRST_MONDAY - (QUARTER_WEEKS - MONTH_WEEKS) * WEEK * DAY_MS;
const MOST = LEVEL_COUNT - 1;
const LEVELS = [2, MOST - 1, 2, 0, MOST, 2, 1, 1, MOST - 1, 2, MOST, 0, MOST - 1];

const LEVEL_CLASS = [
  "bg-surface-3",
  "bg-success/25",
  "bg-success/45",
  "bg-success/70",
  "bg-success",
] as const;

const MONTH_DAY = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

type Day = { date: number; level: number };

/** A learner's days: the same levels on every render, so pictures of it match. */
function makeDays({ empty, from }: { empty: boolean; from: number }): Day[] {
  const count = Math.round((TODAY - from) / DAY_MS) + 1;

  return Array.from({ length: count }, (_, index) => ({
    date: from + index * DAY_MS,
    level: empty ? 0 : (LEVELS[index % LEVELS.length] ?? 0),
  }));
}

function toWeeks(days: readonly Day[]): Day[][] {
  return Array.from({ length: Math.ceil(days.length / WEEK) }, (_, week) =>
    days.slice(week * WEEK, (week + 1) * WEEK),
  );
}

function toDetails(days: readonly Day[]): ChartPointDetail[] {
  return days.map((day) => [MONTH_DAY.format(day.date), `${day.level * MINUTES_A_LEVEL} min`]);
}

function Legend() {
  return (
    <ContributionCalendarLegend aria-label="Study time, from less to more">
      <ContributionCalendarLegendLabel>Less</ContributionCalendarLegendLabel>
      {LEVEL_CLASS.map((level) => (
        <ContributionCalendarLegendSwatch className={level} key={level} />
      ))}
      <ContributionCalendarLegendLabel>More time</ContributionCalendarLegendLabel>
    </ContributionCalendarLegend>
  );
}

function Weeks({
  empty = false,
  from = FIRST_MONDAY,
  size,
}: {
  empty?: boolean;
  from?: number;
  size: "page" | "row";
}) {
  const days = makeDays({ empty, from });

  return (
    <WeekGrid defaultIndex={days.length - 1} details={toDetails(days)} size={size}>
      <WeekGridHead>
        {LETTERS.map((letter, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Weekdays are positions: two share a letter.
          <span key={index}>{letter}</span>
        ))}
      </WeekGridHead>

      <WeekGridWeeks aria-label="Study time a day">
        {toWeeks(days).map((week, weekIndex) => (
          <WeekGridWeek key={week[0]?.date} label={MONTH_DAY.format(week[0]?.date)}>
            {week.map((day, dayIndex) => (
              <WeekGridDay
                className={LEVEL_CLASS[day.level]}
                index={weekIndex * WEEK + dayIndex}
                key={day.date}
                today={day.date === TODAY}
              />
            ))}
          </WeekGridWeek>
        ))}
      </WeekGridWeeks>
    </WeekGrid>
  );
}

/** A year keeps the calendar of days the statistics pages draw today: a column a week, scrolled sideways. */
function Year() {
  const days = makeDays({ empty: false, from: TODAY - (YEAR_WEEKS * WEEK - 2) * DAY_MS });
  const weeks = toWeeks(days);

  return (
    <ContributionCalendar
      defaultIndex={days.length - 1}
      details={toDetails(days)}
      recentOnPhone
      weeks={weeks.length}
    >
      <ContributionCalendarViewport>
        <ContributionCalendarContent>
          <ContributionCalendarGrid aria-label="Study time a day">
            {weeks.map((week, weekIndex) => (
              <ContributionCalendarWeek key={week[0]?.date}>
                {week.map((day, dayIndex) => (
                  <ContributionCalendarDay
                    className={LEVEL_CLASS[day.level]}
                    index={weekIndex * WEEK + dayIndex}
                    key={day.date}
                  />
                ))}
              </ContributionCalendarWeek>
            ))}
          </ContributionCalendarGrid>
        </ContributionCalendarContent>
      </ContributionCalendarViewport>
      <Legend />
    </ContributionCalendar>
  );
}

export function WeekGridSpecimen({ state }: { state: string }) {
  return (
    <SpecimenPage>
      <BigQuantity className="text-[2.75rem] leading-none">
        {state === "empty" ? "0 days studied" : "15 days studied"}
      </BigQuantity>

      {state === "stats" && <Weeks size="row" />}
      {state === "empty" && <Weeks empty size="row" />}
      {state === "activity" && (
        <>
          <Weeks size="page" />
          <Legend />
        </>
      )}
      {state === "months" && (
        <>
          <Weeks from={QUARTER_START} size="row" />
          <Legend />
        </>
      )}
      {state === "year" && <Year />}
    </SpecimenPage>
  );
}
