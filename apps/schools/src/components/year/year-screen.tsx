"use client";

import { GradeTabs } from "@/components/app/grade-tabs";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useState } from "react";
import { DayList } from "./day-list";
import { listSpecialDays } from "./group-days";
import { YearCounts } from "./year-counts";
import { YearDetails } from "./year-details";
import { MonthsLegend, YearMonths } from "./year-months";
import { NextYearLink, YearStep } from "./year-steps";
import { type YearView } from "./year-view";

/** A year at a glance: what it waits for, its dates, then its days. Grades whose year is counted apart take turns under the same squares. */
export function YearScreen({
  canClose,
  hasNext,
  year,
}: {
  canClose: boolean;
  /** The year after it is already there. */
  hasNext: boolean;
  year: YearView;
}) {
  const [shown, setShown] = useState(0);
  const calendar = year.calendars[shown] ?? year.calendars[0];
  const canChange = year.state !== "closed";

  return (
    calendar && (
      <div className="flex flex-col gap-9">
        <YearStep canClose={canClose} year={year} />
        <YearDetails calendar={calendar} canChange={canChange} year={year} />
        {!hasNext && year.isEnding && year.state !== "draft" && <NextYearLink yearId={year.id} />}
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

export function YearScreenSkeleton() {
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
