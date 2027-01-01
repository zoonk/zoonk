"use client";

import { DetailRow } from "@/components/app/detail-row";
import {
  ListGroup,
  ListRowLink,
  ListRowIcon,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { CalendarRangeIcon, CalendarOffIcon, ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CycleRow, SplitRow } from "./year-choices";
import { DatesSheet, DayLengthSheet, type DayLength } from "./year-sheets";
import { type YearView } from "./year-view";

type Open = "dates" | "dayLength" | null;

export function YearDetails({
  canChange,
  daysOff,
  lengths,
  year,
}: {
  canChange: boolean;
  daysOff: number;
  lengths: DayLength[];
  year: Pick<YearView, "id" | "starts" | "ends" | "cycle" | "splits" | "terms">;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const formatDuration = useFormatDuration();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const [first] = lengths;
  const dates = formatIsoDateRange({ end: year.ends, locale, start: year.starts, today });

  return (
    <PageSection>
      {!canChange && <p className="text-sm">{dates}</p>}
      <ListGroup>
        {canChange && (
          <>
            <DetailRow
              icon={CalendarRangeIcon}
              label={t("Dates")}
              onOpen={() => setOpen("dates")}
              value={dates}
            />
            {year.splits.length > 1 && <SplitRow year={year} />}
            {first && (
              <DetailRow
                icon={ClockIcon}
                label={t("School day")}
                onOpen={() => setOpen("dayLength")}
                value={
                  lengths.every(({ minutes }) => minutes === first.minutes)
                    ? formatDuration(first.minutes)
                    : t("By grade level")
                }
              />
            )}
            <CycleRow year={year} />
          </>
        )}
        <ListRowLink href={`/settings/year/days?year=${year.id}`}>
          <ListRowIcon>
            <CalendarOffIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Days without class")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {t("{count, plural, one {# day} other {# days}}", { count: daysOff })}
          </ListRowTrailing>
        </ListRowLink>
      </ListGroup>
      {open === "dates" && <DatesSheet onClose={close} year={year} />}
      {open === "dayLength" && <DayLengthSheet lengths={lengths} onClose={close} year={year} />}
    </PageSection>
  );
}
