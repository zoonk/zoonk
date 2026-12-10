"use client";

import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { cn } from "@zoonk/ui/lib/utils";
import { NotebookTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { WeekDayRing, useWeekDayText } from "../_components/week-row";
import { useFormatWeekday } from "../_utils/iso-date";
import { toLabelCase } from "../_utils/label-case";
import { useFormatDuration } from "../_utils/time-format";
import { useTodayScreen } from "./today-context";

const SECONDS_PER_MINUTE = 60;

type WeekDay = GoalTodayView["week"]["days"][number];

function WeekDayItem({ day, isToday }: { day: WeekDay; isToday: boolean }) {
  const formatWeekday = useFormatWeekday();
  const formatDuration = useFormatDuration();
  const dayText = useWeekDayText();
  const date = new Date(day.date);
  const minutes = Math.ceil(day.seconds / SECONDS_PER_MINUTE);

  return (
    <li>
      <ListRow data-slot="today-week-day">
        <ListRowLeading>
          <WeekDayRing isToday={isToday} size="key" studied={day.studied} />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle
              aria-hidden="true"
              className={cn(!day.studied && !isToday && "text-muted-foreground font-normal")}
            >
              {toLabelCase(formatWeekday(date, "long"))}
            </ListRowTitle>
            <span className="sr-only">{dayText({ date, isToday, studied: day.studied })}</span>
          </ListRowContent>
          {minutes > 0 && <ListRowTrailing>{formatDuration(minutes)}</ListRowTrailing>}
        </ListRowBody>
      </ListRow>
    </li>
  );
}

/** The week behind Today's row: each day's ring with the time studied on it, then the week's summary. */
export function TodayWeekSheet() {
  const t = useExtracted();
  const { actions, today } = useTodayScreen();
  const { days, today: localDate } = today.week;

  return (
    <div className="flex flex-col gap-6">
      <ListGroup>
        <ol aria-label={t("This week")}>
          {days.map((day) => (
            <WeekDayItem day={day} isToday={day.date === localDate} key={day.date} />
          ))}
        </ol>
      </ListGroup>

      <ListGroup>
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
    </div>
  );
}
