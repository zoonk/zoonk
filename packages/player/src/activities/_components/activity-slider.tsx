"use client";

import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderLabel,
  SliderThumb,
  SliderTrack,
} from "@zoonk/ui/components/slider";
import { cn } from "@zoonk/ui/lib/utils";

export function ActivitySlider({
  className,
  disabled,
  label,
  max,
  min,
  onValueChange,
  scale,
  plot,
  step,
  value,
  valueLabel,
  valueText,
}: {
  className?: string;
  disabled?: boolean;
  label: string;
  max: number;
  min: number;
  onValueChange: (value: number) => void;
  scale: React.ReactNode;
  plot?: { left: number; right: number };
  step: number;
  value: number;
  valueLabel: string;
  valueText: string;
}) {
  return (
    <Slider
      className={cn("gap-0", className)}
      disabled={disabled}
      max={max}
      min={min}
      onValueChange={(next) => onValueChange(typeof next === "number" ? next : (next[0] ?? min))}
      thumbAlignment={plot ? "center" : "edge"}
      step={step}
      value={value}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <SliderLabel>{label}</SliderLabel>
        <span aria-hidden="true" className="text-sm font-semibold tabular-nums">
          {valueLabel}
        </span>
      </div>

      <SliderControl
        className="data-disabled:opacity-100"
        style={plot ? { paddingLeft: plot.left, paddingRight: plot.right } : undefined}
      >
        <SliderTrack className="bg-neutral-500">
          <SliderIndicator />
          <SliderThumb aria-valuetext={valueText} />
        </SliderTrack>
      </SliderControl>

      {scale}
    </Slider>
  );
}
