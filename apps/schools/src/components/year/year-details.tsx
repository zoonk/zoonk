"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import {
  CalendarRangeIcon,
  CircleAlertIcon,
  ClockIcon,
  type LucideIcon,
  Repeat2Icon,
  SplitIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  CycleSheet,
  DatesSheet,
  DayLengthSheet,
  HolidaySheet,
  SplitSheet,
  toCycleKey,
  useCycleNames,
} from "./year-sheets";
import { type YearCalendar, type YearView } from "./year-view";

function DetailRow({
  icon: Icon,
  label,
  onOpen,
  value,
}: {
  icon: LucideIcon;
  label: string;
  onOpen: () => void;
  value: React.ReactNode;
}) {
  return (
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{value}</ListRowTrailing>
    </ListRowButton>
  );
}

type Open = "cycle" | "dates" | "dayLength" | "split" | { holiday: string } | null;

/** How this year is laid out, each line opening what changes it. */
export function YearDetails({ calendar, year }: { calendar: YearCalendar; year: YearView }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const cycles = useCycleNames();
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
        {year.splits.length > 1 && (
          <DetailRow
            icon={SplitIcon}
            label={t("How the year is split")}
            onOpen={() => setOpen("split")}
            value={year.splits.find(({ isUsed }) => isUsed)?.name}
          />
        )}
        {countsTime && minutesADay !== null && (
          <DetailRow
            icon={ClockIcon}
            label={t("School day")}
            onOpen={() => setOpen("dayLength")}
            value={formatDuration(minutesADay)}
          />
        )}
        <DetailRow
          icon={Repeat2Icon}
          label={t("Timetable")}
          onOpen={() => setOpen("cycle")}
          value={cycles[toCycleKey(year.cycle)]}
        />
      </ListGroup>
      {open === "dates" && <DatesSheet onClose={close} year={year} />}
      {open === "split" && <SplitSheet onClose={close} year={year} />}
      {open === "dayLength" && minutesADay !== null && (
        <DayLengthSheet calendar={calendar} minutes={minutesADay} onClose={close} year={year} />
      )}
      {open === "cycle" && <CycleSheet onClose={close} year={year} />}
      {holiday && <HolidaySheet holiday={holiday} onClose={close} year={year} />}
    </PageSection>
  );
}
