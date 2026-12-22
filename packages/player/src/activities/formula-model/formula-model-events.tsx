"use client";

import { Switch } from "@zoonk/ui/components/switch";
import { useExtracted } from "next-intl";
import { type ModelValues } from "../_utils/formula-model";

type ModelEvent = { label: string; name: string };

export function FormulaModelEvents({
  disabled,
  events,
  onToggle,
  values,
}: {
  disabled: boolean;
  events: readonly ModelEvent[];
  onToggle: (name: string) => void;
  values: ModelValues;
}) {
  const t = useExtracted();

  return (
    <div aria-label={t("What-if events")} className="flex flex-wrap gap-x-6 gap-y-2" role="group">
      {events.map((event) => (
        <label
          className="flex min-h-11 items-center gap-3 text-sm font-medium select-none"
          key={event.name}
        >
          {event.label}
          <Switch
            checked={values[event.name] === 1}
            disabled={disabled}
            onCheckedChange={() => onToggle(event.name)}
          />
        </label>
      ))}
    </div>
  );
}

export function FormulaModelLegend({
  activeLabels,
  kind,
}: {
  activeLabels: string;
  kind: "start" | "whatIf";
}) {
  const t = useExtracted();

  return (
    <div
      aria-hidden="true"
      className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs"
    >
      <span className="flex items-center gap-1.5">
        <span className="bg-viz-accent h-0.5 w-4 rounded-full" />
        {kind === "whatIf" ? activeLabels : t("Now")}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="border-muted-foreground w-4 border-t-2 border-dashed" />
        {kind === "whatIf" ? t("Before") : t("At the start")}
      </span>
    </div>
  );
}
