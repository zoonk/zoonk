"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { hashSeed } from "@zoonk/utils/seeded-random";
import { Play } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { z } from "zod";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityReadout,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivitySlider } from "../_components/activity-slider";
import { usePracticeState } from "../_utils/use-practice-state";
import { useReducedMotion } from "../_utils/use-reduced-motion";
import { useRevealCount } from "../_utils/use-reveal-count";
import { type RandomSimulationMode } from "./random-simulation-mode";
import { SampleSizeStops } from "./sample-size-stops";
import {
  histogram,
  middleRange,
  samplingDomain,
  simulateSamples,
  truthOf,
  valueDigits,
} from "./sampling";
import { SamplingChart } from "./sampling-chart";
import { useSamplingFormat } from "./use-sampling-format";

const runIndexSchema = z.int().nonnegative();
const sizeSchema = z.int().nonnegative();

type SamplingProps = RandomSimulationMode<"sampling">;

function useRuns({
  content,
  runIndex,
  size,
}: {
  content: SamplingProps["content"];
  runIndex: number;
  size: number;
}) {
  const { population, runs } = content.fields;
  const seed = hashSeed(`${JSON.stringify(content.fields)}:${size}`) + runIndex;

  return {
    results: useMemo(
      () => simulateSamples({ population, runs, seed, size }),
      [population, runs, seed, size],
    ),
    seed,
  };
}

export function SamplingSimulation({ content, labelId, phase }: SamplingProps) {
  const t = useExtracted();
  const reducedMotion = useReducedMotion();
  const { fields } = content;
  const { format, formatMargin, formatSize, formatValue } = useSamplingFormat(fields);
  const start = fields.sampleSizes.length - 1;

  const [sizeIndex, setSizeIndex] = usePracticeState("sizeIndex", sizeSchema, start);

  const [runIndex, setRunIndex] = usePracticeState("runIndex", runIndexSchema, 0);
  const isChecked = phase === "checked";
  const smallest = fields.sampleSizes[0] ?? 1;
  const size = fields.sampleSizes[sizeIndex] ?? smallest;
  const domain = samplingDomain(fields.population, smallest);
  const truth = truthOf(fields.population);
  const selected = useRuns({ content, runIndex, size });
  const baseline = useRuns({ content, runIndex, size: smallest });

  const revealed = useRevealCount({
    instant: reducedMotion || (runIndex === 0 && sizeIndex === start),
    runKey: selected.seed,
    total: fields.runs,
  });

  const shown = selected.results.slice(0, revealed);
  const isDone = shown.length === selected.results.length;
  const range = middleRange(selected.results);
  const margin = (range[1] - range[0]) / 2;
  const digits = valueDigits({ margin, population: fields.population });
  const formatResult = (value: number) => formatValue(value, digits);
  const bins = histogram(shown, domain);
  const comparison = size === smallest ? null : histogram(baseline.results, domain);

  const maxCount = Math.max(
    ...histogram(selected.results, domain).map((bin) => bin.count),
    ...(comparison ?? []).map((bin) => bin.count),
    1,
  );

  const sizeLabel = fields.sizeLabel ?? t("Sample size");

  const summary = t(
    "{runs} samples of {size} from {population}. The true value is {truth}; 95% of samples landed between {from} and {to}.",
    {
      from: formatResult(range[0]),
      population: fields.populationLabel,
      runs: format(fields.runs),
      size: formatSize(size),
      to: formatResult(range[1]),
      truth: formatResult(truth),
    },
  );

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="flex flex-col gap-0.5">
          <ActivityCanvasLabel className="text-sm">
            {t("95% of samples land within")}
          </ActivityCanvasLabel>
          <ActivityCanvasLabel>{fields.populationLabel}</ActivityCanvasLabel>
        </div>

        <ActivityReadout
          aria-hidden="true"
          className={cn(
            "whitespace-nowrap motion-safe:transition-colors",
            isDone ? "text-viz-accent" : "text-muted-foreground",
          )}
        >
          {formatMargin(margin)}
        </ActivityReadout>
      </div>

      <SamplingChart
        comparison={comparison}
        domain={domain}
        format={formatResult}
        maxCount={maxCount}
        range={range}
        rangeLabel={t("{from} to {to}", {
          from: formatResult(range[0]),
          to: formatResult(range[1]),
        })}
        results={bins}
        truth={truth}
        truthLabel={t("True value: {value}", { value: formatResult(truth) })}
      />

      {comparison && (
        <div
          aria-hidden="true"
          className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums"
        >
          <span className="flex items-center gap-1.5">
            <span className="bg-muted-foreground/30 size-2.5 rounded-sm" />
            {formatSize(smallest)}
          </span>
          <span className="text-foreground flex items-center gap-1.5 font-medium">
            <span className="bg-viz-accent size-2.5 rounded-sm" />
            {formatSize(size)}
          </span>
        </div>
      )}

      <ActivitySlider
        disabled={isChecked}
        label={sizeLabel}
        max={fields.sampleSizes.length - 1}
        min={0}
        onValueChange={setSizeIndex}
        scale={
          <SampleSizeStops
            index={sizeIndex}
            labels={fields.sampleSizes.map((item) => formatSize(item))}
          />
        }
        step={1}
        value={sizeIndex}
        valueLabel={formatSize(size)}
        valueText={t("{size}. 95% of samples within {margin}.", {
          margin: formatMargin(margin),
          size: formatSize(size),
        })}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm tabular-nums">
          <span aria-live="polite">
            {isDone &&
              t({
                description: "{size} is how many items each sample has.",
                message: "{runs} samples of {size}",
                values: { runs: format(fields.runs), size: formatSize(size) },
              })}
          </span>
          {!isDone && (
            <span aria-hidden="true">
              {t("Running {count} of {runs}…", {
                count: format(shown.length),
                runs: format(fields.runs),
              })}
            </span>
          )}
        </p>

        <Button
          disabled={!isDone}
          onClick={() => setRunIndex(runIndex + 1)}
          className="min-h-11"
          size="lg"
          variant="outline"
        >
          <Play aria-hidden="true" />
          {t("Run again")}
        </Button>
      </div>

      <ActivityTextAlternative>{summary}</ActivityTextAlternative>
    </ActivityCanvas>
  );
}
