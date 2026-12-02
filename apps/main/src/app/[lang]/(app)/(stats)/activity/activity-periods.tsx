"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

export const ACTIVITY_PERIODS = ["month", "quarter", "year"] as const;

export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

type PeriodView = {
  grid: React.ReactNode;
  label: string;
  readout: React.ReactNode;
  totals: React.ReactNode;
};

function PeriodMenu({
  labels,
  onChange,
  period,
}: {
  labels: Record<ActivityPeriod, string>;
  onChange: (period: ActivityPeriod) => void;
  period: ActivityPeriod;
}) {
  const choose = (value: unknown) => {
    const next = ACTIVITY_PERIODS.find((item) => item === value);

    if (next) {
      onChange(next);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button className="mb-1 shrink-0" edge="end" size="sm" variant="ghost" />}
      >
        {labels[period]}
        <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup onValueChange={choose} value={period}>
          {ACTIVITY_PERIODS.map((item) => (
            <DropdownMenuRadioItem closeOnClick key={item} value={item}>
              {labels[item]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The same page over a month, three months or a year: each view is drawn on the server, and the
 * menu beside the readout picks one without a trip to it.
 */
export function ActivityPeriods({ views }: { views: Record<ActivityPeriod, PeriodView> }) {
  const [period, setPeriod] = useState<ActivityPeriod>("month");
  const view = views[period];
  const labels = { month: views.month.label, quarter: views.quarter.label, year: views.year.label };

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          {view.readout}
          <PeriodMenu labels={labels} onChange={setPeriod} period={period} />
        </div>
        {view.grid}
      </div>
      {view.totals}
    </>
  );
}
