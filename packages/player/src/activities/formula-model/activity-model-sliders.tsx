"use client";

import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { useExtracted } from "next-intl";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { ActivitySlider } from "../_components/activity-slider";
import { ActivityStepper } from "../_components/activity-stepper";
import { type ModelValues } from "../_utils/formula-model";

type Variable = ActivityContentFor<"formulaModel">["fields"]["variables"][number];

export function ActivityModelSliders({
  baseline,
  disabled,
  onChange,
  output,
  plot,
  values,
  variables,
}: {
  baseline: ModelValues | undefined;
  disabled: boolean;
  onChange: (name: string, value: number) => void;
  plot?: { name: string; left: number; right: number };
  output: { label: string; value: string } | undefined;
  values: ModelValues;
  variables: readonly Variable[];
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <div className="flex flex-col gap-4" data-slot="activity-model-sliders">
      {variables.map((variable) => {
        const value = values[variable.name] ?? variable.initial;
        const formatInput = (input: number) => format(input, { unit: variable.unit });

        if (variable.choices) {
          return (
            <div key={variable.name} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{variable.label}</span>
              <ActivitySelectGrid
                label={variable.label}
                columns={variable.choices.length === 3 ? 3 : 2}
              >
                {variable.choices.map((choice) => (
                  <ActivitySelectGridItem
                    key={choice.value}
                    className="wrap-anywhere"
                    disabled={disabled}
                    isSelected={choice.value === value}
                    onToggle={() => onChange(variable.name, choice.value)}
                  >
                    {choice.label}
                  </ActivitySelectGridItem>
                ))}
              </ActivitySelectGrid>
            </div>
          );
        }

        if (variable.control === "stepper") {
          return (
            <div
              key={variable.name}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
            >
              <span className="text-sm font-medium wrap-anywhere">{variable.label}</span>
              <ActivityStepper
                label={variable.label}
                decrease={
                  !disabled && value > variable.min
                    ? () => onChange(variable.name, value - variable.step)
                    : undefined
                }
                increase={
                  !disabled && value < variable.max
                    ? () => onChange(variable.name, value + variable.step)
                    : undefined
                }
              >
                {formatInput(value)}
              </ActivityStepper>
            </div>
          );
        }

        const start = formatInput(baseline?.[variable.name] ?? value);
        const current = formatInput(value);
        const reading = start === current ? current : `${start} → ${current}`;

        return (
          <ActivitySlider
            disabled={disabled}
            key={variable.name}
            label={variable.label}
            max={variable.max}
            min={variable.min}
            onValueChange={(next) => onChange(variable.name, next)}
            plot={variable.name === plot?.name ? plot : undefined}
            scale={
              variable.name !== plot?.name && (
                <div
                  aria-hidden="true"
                  className="text-muted-foreground flex justify-between text-xs tabular-nums"
                >
                  <span>{formatInput(variable.min)}</span>
                  <span>{formatInput(variable.max)}</span>
                </div>
              )
            }
            step={variable.step}
            value={value}
            valueLabel={reading}
            valueText={
              output
                ? t("{input}. {output}: {value}", {
                    input: reading,
                    output: output.label,
                    value: output.value,
                  })
                : reading
            }
          />
        );
      })}
    </div>
  );
}
