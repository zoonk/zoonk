"use client";

import { DetailRow } from "@/components/app/detail-row";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { CalendarRangeIcon, CircleAlertIcon, ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CycleRow, SplitRow } from "./year-choices";
import { DatesSheet, DayLengthSheet, HolidaySheet } from "./year-sheets";
import { type YearCalendar, type YearView } from "./year-view";

type Open = "dates" | "dayLength" | { holiday: string } | null;

/** How this year is laid out, each line opening what changes it. */
export function YearDetails({ calendar, year }: { calendar: YearCalendar; year: YearView }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const formatDuration = useFormatDuration();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const { minutesADay } = calendar;
  const countsTime = calendar.counts.some(({ unit }) => unit === "hours" || unit === "minutes");

  const holiday =
    typeof open === "object" && open
      ? year.undated.find(({ key }) => key === open.holiday)
      : undefined;

  return (
    <PageSection className="max-w-column">
      <PageSectionTitle>
        {t({
          description: "Over a school year's dates, terms and timetable.",
          message: "How it’s set up",
        })}
      </PageSectionTitle>
      <ListGroup>
        {year.undated.map(({ key, name }) => (
          <DetailRow
            icon={CircleAlertIcon}
            key={key}
            label={name}
            onOpen={() => setOpen({ holiday: key })}
            value={t({
              description: "Beside a holiday whose date isn't announced.",
              message: "No date yet",
            })}
          />
        ))}
        <DetailRow
          icon={CalendarRangeIcon}
          label={t("Dates")}
          onOpen={() => setOpen("dates")}
          value={formatIsoDateRange({ end: year.ends, locale, start: year.starts, today })}
        />
        {year.splits.length > 1 && <SplitRow year={year} />}
        {countsTime && minutesADay !== null && (
          <DetailRow
            icon={ClockIcon}
            label={t("School day")}
            onOpen={() => setOpen("dayLength")}
            value={formatDuration(minutesADay)}
          />
        )}
        <CycleRow year={year} />
      </ListGroup>
      {open === "dates" && <DatesSheet onClose={close} year={year} />}
      {open === "dayLength" && minutesADay !== null && (
        <DayLengthSheet calendar={calendar} minutes={minutesADay} onClose={close} year={year} />
      )}
      {holiday && <HolidaySheet holiday={holiday} onClose={close} year={year} />}
    </PageSection>
  );
}
