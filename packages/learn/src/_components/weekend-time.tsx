"use client";

import { isWeekend } from "@zoonk/core/plans/planner/week-shape";
import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ListRowTitle } from "./list-group";

type MissingDays = "weekdays" | "weekend";

/** A weekend time of its own needs a weekend day to use it and a weekday whose time it differs from. */
export function getMissingDays(days: readonly number[]): MissingDays | null {
  if (!days.some((day) => isWeekend(day))) {
    return "weekend";
  }

  return days.some((day) => !isWeekend(day)) ? null : "weekdays";
}

/**
 * The weekend's time field shows only while the switch is on, right under it: off, the weekend
 * takes the weekdays' time. The switch itself shows only once the week has a weekend day and a
 * weekday (`missing` names the days it still needs).
 */
export function WeekendTime({
  checked,
  children,
  className,
  icon,
  missing = null,
  onCheckedChange,
  readOnly,
}: {
  checked: boolean;
  children: (label: string) => React.ReactNode;
  className?: string;
  /** A mark before the label, where the switch is one of a list's rows. */
  icon?: React.ReactNode;
  missing?: MissingDays | null;
  onCheckedChange: (checked: boolean) => void;
  readOnly?: boolean;
}) {
  const t = useExtracted();
  const switchId = useId();
  const fieldId = useId();
  const timeLabel = t("Weekend time");

  if (missing) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2" data-slot="weekend-time">
      <div className="min-h-control flex items-center justify-between gap-3">
        <label
          className={cn("flex cursor-pointer items-center gap-3", className)}
          htmlFor={switchId}
        >
          {icon && (
            <span
              aria-hidden="true"
              className="text-muted-foreground flex w-4 shrink-0 justify-center [&_svg]:size-4"
            >
              {icon}
            </span>
          )}
          <ListRowTitle>
            {t({
              description: "A switch to study a different amount of time a day on weekends.",
              message: "Different time on weekends",
            })}
          </ListRowTitle>
        </label>
        <Switch
          aria-controls={checked ? fieldId : undefined}
          checked={checked}
          id={switchId}
          onCheckedChange={onCheckedChange}
          readOnly={readOnly}
        />
      </div>

      {checked && (
        <div className="flex flex-col gap-1" id={fieldId}>
          <span className="text-sm font-medium">{timeLabel}</span>
          {children(timeLabel)}
        </div>
      )}
    </div>
  );
}
