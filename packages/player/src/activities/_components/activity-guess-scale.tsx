"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@zoonk/ui/components/slider";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { cn } from "@zoonk/ui/lib/utils";
import { tickCounts } from "@zoonk/utils/plot-scale";
import { MapPin } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import {
  type GuessScale,
  SCALE_POSITIONS,
  roundGuess,
  scaleTicks,
  shareOfValue,
  valueAtPosition,
} from "../_utils/guess-scale";
import { tickLabels } from "../_utils/plot-ticks";
import { ActivityCanvasLabel } from "./activity-canvas";
import { useGuessFormat } from "./guess-format";
import { useAxisLabels } from "./use-axis-labels";

const HALF = 0.5;
const PERCENT = 100;

function ScaleChip({
  children,
  className,
  isLower = false,
  share,
  trackWidth,
}: {
  children: React.ReactNode;
  className?: string;
  isLower?: boolean;
  share: number;
  trackWidth: number;
}) {
  const { ref, width } = useMeasuredWidth<HTMLSpanElement>(0);
  const centered = share * trackWidth - width * HALF;
  const left = Math.max(0, Math.min(centered, trackWidth - width));

  return (
    <span className={cn("absolute", isLower ? "top-9" : "top-0")} ref={ref} style={{ left }}>
      <span
        className={cn(
          "flex h-7 items-center gap-1 rounded-md px-2.5 text-sm font-medium whitespace-nowrap tabular-nums",
          className,
        )}
      >
        {children}
      </span>
    </span>
  );
}

function GapBand({ from, to }: { from: number; to: number }) {
  const [left, right] = [Math.min(from, to), Math.max(from, to)];

  return (
    <span
      aria-hidden="true"
      className={cn(ACTIVITY_COLOR.guess.soft, "absolute inset-y-0 rounded-full")}
      style={{ left: `${left * PERCENT}%`, width: `${(right - left) * PERCENT}%` }}
    />
  );
}

export function ActivityGuessScale({
  actual,
  disabled,
  guess,
  onGuessChange,
  scale,
  unit,
}: {
  actual: number | null;
  disabled: boolean;
  guess: number | null;
  onGuessChange: (value: number) => void;
  scale: GuessScale;
  unit?: string;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const share = guess === null ? HALF : shareOfValue(scale, guess);
  const actualShare = actual === null ? null : shareOfValue(scale, actual);
  const { accessible, label, money, value: formatValue } = useGuessFormat(unit);
  const { ref: trackRef, width: trackWidth } = useMeasuredWidth<HTMLDivElement>(0);

  const ticks = scaleTicks(scale);

  const { format: formatTick } = tickLabels({
    format: (value, compact) =>
      format(value, {
        compact,
        maximumFractionDigits: money && compact ? 1 : undefined,
        unit: money ? unit : undefined,
      }),
    ticks,
  });

  const {
    ref: tickRef,
    shown: visibleTicks,
    starts,
  } = useAxisLabels<HTMLDivElement>({
    choices: tickCounts().map((count) => scaleTicks(scale, count)),
    domain: [scale.min, scale.max],
    format: formatTick,
    position: (value) => shareOfValue(scale, value) * trackWidth,
    range: [0, trackWidth],
  });

  function handleChange(position: number) {
    onGuessChange(roundGuess(valueAtPosition(scale, position)));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative pt-18" ref={trackRef}>
        {actual !== null && actualShare !== null && (
          <ScaleChip
            className={cn(
              ACTIVITY_COLOR.right.soft,
              ACTIVITY_COLOR.right.text,
              "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 font-semibold",
            )}
            share={actualShare}
            trackWidth={trackWidth}
          >
            {t("Real value: {value}", { value: formatValue(actual) })}
          </ScaleChip>
        )}

        <ScaleChip
          className="bg-background text-muted-foreground"
          isLower
          share={share}
          trackWidth={trackWidth}
        >
          {disabled && guess !== null && <MapPin aria-hidden="true" className="size-3" />}
          {guess === null
            ? t("Move the slider to guess")
            : t("Your guess: {value}", { value: formatValue(guess) })}
        </ScaleChip>

        {label && <ActivityCanvasLabel>{label}</ActivityCanvasLabel>}
        <Slider
          disabled={disabled}
          max={SCALE_POSITIONS}
          min={0}
          onValueChange={(next) => handleChange(typeof next === "number" ? next : (next[0] ?? 0))}
          step={1}
          thumbAlignment="center"
          value={Math.round(share * SCALE_POSITIONS)}
        >
          <SliderControl className="data-disabled:opacity-100">
            <SliderTrack className="bg-neutral-500">
              {guess !== null && <SliderIndicator />}
              {guess !== null && actualShare !== null && <GapBand from={share} to={actualShare} />}

              {actualShare !== null && (
                <span
                  aria-hidden="true"
                  className={cn(
                    ACTIVITY_COLOR.right.solid,
                    "ring-success/20 absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4",
                  )}
                  style={{ left: `${actualShare * PERCENT}%` }}
                />
              )}

              <SliderThumb
                aria-label={t({
                  description:
                    "[slider-label] Names the control the learner uses to enter a numerical estimate.",
                  id: "numericalGuessLabel",
                  message: "Your guess",
                })}
                aria-valuetext={
                  guess === null
                    ? [t("No guess yet"), label].filter(Boolean).join(". ")
                    : accessible(guess)
                }
              />
            </SliderTrack>
          </SliderControl>
        </Slider>

        <div
          aria-hidden="true"
          data-slot="guess-ticks"
          ref={tickRef}
          style={{ visibility: trackWidth > 0 ? "visible" : "hidden" }}
          className="text-muted-foreground relative h-5 text-xs tabular-nums"
        >
          {visibleTicks.map((tick) => (
            <span
              className="absolute top-0 whitespace-nowrap"
              key={tick}
              style={{ left: starts[tick] ?? shareOfValue(scale, tick) * trackWidth }}
            >
              {formatTick(tick)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
