"use client";

import { DetailRow } from "@/components/app/detail-row";
import { GradeTabs } from "@/components/app/grade-tabs";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DayList } from "./day-list";
import { listSpecialDays } from "./group-days";
import { YearCounts } from "./year-counts";
import { MonthsLegend, YearMonths } from "./year-months";
import { HolidaySheet } from "./year-sheets";
import { type YearView } from "./year-view";

export function YearDays({ year }: { year: YearView }) {
  const t = useExtracted();
  const [undated, setUndated] = useState<string | null>(null);
  const holiday = year.undated.find(({ key }) => key === undated);
  const [shown, setShown] = useState(0);
  const calendar = year.calendars[shown] ?? year.calendars[0];
  const canChange = year.state !== "closed";

  return (
    calendar && (
      <div className="flex flex-col gap-9">
        <div className="flex flex-col gap-7">
          <GradeTabs
            groups={year.calendars.map(({ name }, index) => ({ key: String(index), name }))}
            onShow={(key) => setShown(Number(key))}
            shown={String(shown)}
          />
          <YearCounts calendar={calendar} canMakeUp={canChange} />
          <MonthsLegend days={calendar.days} />
          <YearMonths days={calendar.days} />
        </div>
        {canChange && year.undated.length > 0 && (
          <ListGroup>
            {year.undated.map(({ key, name }) => (
              <DetailRow
                icon={CircleAlertIcon}
                key={key}
                label={name}
                onOpen={() => setUndated(key)}
                value={t({
                  description: "Beside a holiday whose date isn't announced.",
                  message: "No date yet",
                })}
              />
            ))}
          </ListGroup>
        )}
        {canChange && holiday && (
          <HolidaySheet holiday={holiday} onClose={() => setUndated(null)} year={year} />
        )}
        <DayList
          canChange={canChange}
          groups={listSpecialDays({ calendar, ownDays: year.ownDays })}
          yearId={year.id}
        />
      </div>
    )
  );
}

const MONTHS = Array.from({ length: 10 }, (_, index) => index);

export function YearDaysSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-7">
      <Skeleton className="h-12 w-44 rounded-lg" />
      <Skeleton className="h-4 w-36 rounded-sm" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-6 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
        {MONTHS.map((month) => (
          <Skeleton className="h-32 w-34 rounded-lg" key={month} />
        ))}
      </div>
    </div>
  );
}
