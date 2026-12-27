"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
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
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { usePracticeState } from "../_utils/use-practice-state";
import { useReducedMotion } from "../_utils/use-reduced-motion";
import { useRevealCount } from "../_utils/use-reveal-count";
import { isHit, isSingleTry, runSimulation } from "./chance";
import { OutcomeHistogram, RunningShareChart } from "./chance-charts";
import { type RandomSimulationMode } from "./random-simulation-mode";

const runIndexSchema = z.int().nonnegative();

type ChanceProps = RandomSimulationMode<"chance">;

const PERCENT = 100;
const SMALL_PERCENT = 10;

function guessValue(content: ChanceProps["content"], answer: ChanceProps["answer"]): number | null {
  const { check } = content;

  if (check.kind !== "choice" || answer?.kind !== "choice") {
    return null;
  }

  return check.options.find((option) => option.id === answer.optionId)?.value ?? null;
}

function usePercent() {
  const format = useFormatNumber();

  return (share: number) =>
    format(share * PERCENT, {
      maximumFractionDigits: share * PERCENT < SMALL_PERCENT ? 1 : 0,
      unit: "%",
    });
}

function hitShare(hits: boolean[]) {
  return hits.length === 0 ? 0 : hits.filter(Boolean).length / hits.length;
}

export function ChanceSimulation({ answer, content, expected, labelId, phase }: ChanceProps) {
  const t = useExtracted();
  const format = useFormatNumber();
  const percent = usePercent();
  const reducedMotion = useReducedMotion();
  const { fields } = content;
  const [runIndex, setRunIndex] = usePracticeState("runIndex", runIndexSchema, 0);
  const isChecked = phase !== "answering";
  const seed = hashSeed(JSON.stringify(fields)) + runIndex;

  const outcomes = useMemo(
    () => runSimulation({ model: fields.model, runs: fields.runs, seed }),
    [fields.model, fields.runs, seed],
  );

  const revealed = useRevealCount({
    instant: reducedMotion,
    runKey: seed,
    total: isChecked ? outcomes.length : 0,
  });

  const shown = outcomes.slice(0, revealed);
  const hits = shown.map((outcome) => isHit(fields.model, outcome));
  const share = hitShare(hits);
  const isDone = isChecked && shown.length === outcomes.length;
  const exact = computeActivityValue(content);
  const guess = guessValue(content, answer);

  const isGuessRight =
    expected?.kind === "choice" &&
    answer?.kind === "choice" &&
    answer.optionId === expected.optionId;

  const runsLabel = t("{runs} runs of {trial}", {
    runs: format(fields.runs),
    trial: fields.trialLabel,
  });

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="flex flex-col gap-0.5">
        <ActivityCanvasLabel className="text-sm">{runsLabel}</ActivityCanvasLabel>
        <div className="flex items-baseline justify-between gap-3">
          <ActivityCanvasLabel className="text-sm">{fields.hitLabel}</ActivityCanvasLabel>
          <ActivityReadout
            aria-hidden="true"
            className={cn(
              ACTIVITY_COLOR.dataThird.text,
              "min-w-[5ch] shrink-0 text-end whitespace-nowrap",
            )}
          >
            {shown.length === 0 ? "–" : percent(share)}
          </ActivityReadout>
        </div>

        {content.check.kind === "choice" && phase !== "explore" && (
          <ActivityCanvasLabel className="text-sm">
            {t("Your guess: {value}", { value: guess === null ? "–" : percent(guess) })}
          </ActivityCanvasLabel>
        )}
      </div>

      {/* The run's chart and result have their room before the check, so the question under the board stays put. */}
      <div className="relative flex flex-col gap-3">
        <div aria-hidden={!isChecked || undefined} className={cn(!isChecked && "invisible")}>
          {fields.model.kind === "sharedBirthday" ? (
            <RunningShareChart
              guess={guess}
              isGuessRight={isGuessRight}
              guessLabel={guess === null ? "" : t("Your guess: {value}", { value: percent(guess) })}
              hits={hits}
              runs={fields.runs}
            />
          ) : (
            <OutcomeHistogram
              allOutcomes={outcomes}
              isHit={(outcome) => isHit(fields.model, outcome)}
              isYesNo={isSingleTry(fields.model)}
              shownOutcomes={shown}
            />
          )}
        </div>

        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3",
            !isDone && "invisible",
          )}
          inert={!isDone}
        >
          {exact !== null && (
            <p className="text-sm tabular-nums">
              {t("The exact chance is {exact}.", { exact: percent(exact) })}
            </p>
          )}

          <Button onClick={() => setRunIndex(runIndex + 1)} size="lg" variant="outline">
            <Play aria-hidden="true" />
            {t("Run again")}
          </Button>
        </div>

        {!isChecked && !answer && (
          <p className="text-muted-foreground absolute inset-0 flex items-center justify-center text-center text-sm">
            {t("Pick your guess, then check it to run the simulation.")}
          </p>
        )}
      </div>

      <ActivityTextAlternative>
        {isChecked
          ? t("{runs}: {hit} came up in {share} of them.", {
              hit: fields.hitLabel,
              runs: runsLabel,
              share: percent(share),
            })
          : runsLabel}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
