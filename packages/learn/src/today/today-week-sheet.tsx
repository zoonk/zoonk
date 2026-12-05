"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ClockIcon, NotebookTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { GoalRing } from "../_components/goal-ring";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { WEEK_ROW_CLASS, isMissed } from "../_components/week-row";
import { moveFocusWithArrows } from "../_utils/arrow-focus";
import { useFormatDuration } from "../_utils/time-format";
import { useTodayScreen } from "./today-context";
import { WEEK_DAY_SLOT, WeekDayCell } from "./today-week-day";
import { WeeklyRow, isSameDay } from "./today-weekly";

const moveBetweenDays = moveFocusWithArrows(WEEK_DAY_SLOT);

/** The week's days as rings, each one's details a tap away. */
function WeekDays() {
  const t = useExtracted();
  const { today } = useTodayScreen();
  const weeklies = today.weeklyActivities ?? [];
  const { days } = today.session.week;
  const todayIndex = days.findIndex((day) => day.isToday);
  const localDate = days[todayIndex]?.date ?? today.session.localDate;
  const focusIndex = Math.max(0, todayIndex);

  return (
    <div className="flex flex-col gap-1" data-slot="today-week">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The arrow keys move between the buttons inside. */}
      <ol
        aria-label={t("This week")}
        className={cn(WEEK_ROW_CLASS, "py-1")}
        onKeyDown={moveBetweenDays}
      >
        {days.map((day, index) => (
          <li key={day.date.toISOString()}>
            <WeekDayCell
              day={day}
              focusable={index === focusIndex}
              weekly={weeklies.find((weekly) => isSameDay(day.date, weekly.date)) ?? null}
            />
          </li>
        ))}
      </ol>

      {days.some((day) => isMissed(day, localDate)) && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <GoalRing className="size-3.5" share={0} track="missed" />
          {t("Not studied")}
        </p>
      )}
    </div>
  );
}

/**
 * Where the learner stands this week, behind Today's standing row: the week as rings, then the time
 * a day, the week's Trickster, mock or conversation, and the week's summary.
 */
export function TodayWeekSheet() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { actions, today } = useTodayScreen();
  const { days } = today.session.week;

  const inWeek = (today.weeklyActivities ?? []).filter((weekly) =>
    days.some((day) => isSameDay(day.date, weekly.date)),
  );

  const perDay = today.session.minutes.dailyGoal;

  return (
    <>
      <WeekDays />

      <ListGroup>
        <ListRowLink href={actions.adjustTimeHref}>
          <ListRowLeading>
            <ListRowIcon>
              <ClockIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Time a day")}</ListRowTitle>
          </ListRowContent>
          {perDay > 0 && <ListRowTrailing>{formatDuration(perDay)}</ListRowTrailing>}
        </ListRowLink>

        {inWeek.map(
          (weekly) =>
            weekly.date && <WeeklyRow date={weekly.date} key={weekly.activity} weekly={weekly} />,
        )}

        <ListRowLink href={actions.weekSummaryHref}>
          <ListRowLeading>
            <ListRowIcon>
              <NotebookTextIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Weekly summary")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </>
  );
}
