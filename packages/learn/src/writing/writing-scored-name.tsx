"use client";

import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatScore } from "../essay/essay-labels";
import {
  LEVEL_CELLS,
  LEVEL_CELL_COUNT,
  WRITING_LEVELS,
  type WritingLevel,
  useFormatPointsRange,
  useLevelName,
} from "./writing-labels";

export type Score = { decimals?: number; max: number; range: { high: number; low: number } };

/** A name this long leaves no room for its score beside it on a phone. */
export const LONG_NAME = 32;

function ScoreMeter({ max, range }: Score) {
  const low = Math.min(1, range.low / max);
  const high = Math.min(1, range.high / max);

  return (
    <MeterParts as="span" className="w-16 shrink-0 sm:w-20">
      {low > 0 && <MeterPart as="span" className="bg-foreground" weight={low} />}
      {high > low && <MeterPart as="span" className="bg-foreground/30" weight={high - low} />}
      {high < 1 && <MeterPart as="span" weight={1 - high} />}
    </MeterParts>
  );
}

function LevelCells({ level }: { level: WritingLevel }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">
      {Array.from({ length: LEVEL_CELL_COUNT }, (_, index) => (
        <span
          className={cn(
            "rounded-meter size-2",
            index < LEVEL_CELLS[level] ? "bg-success" : "bg-surface-3",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

/** As wide as the longest level's name, so the marks before it start at one place on every row. */
function LevelName({ className, level }: { className?: string; level: WritingLevel }) {
  const levelName = useLevelName();

  return (
    <span className={cn("text-muted-foreground grid text-xs", className)}>
      {WRITING_LEVELS.map((other) => (
        <span
          aria-hidden={other !== level}
          className={cn("col-start-1 row-start-1", other !== level && "invisible")}
          key={other}
        >
          {levelName(other)}
        </span>
      ))}
    </span>
  );
}

function useScoreLabel() {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const formatPoints = useFormatPointsRange();

  return ({ decimals, max, range }: Score) =>
    t("{score} of {max}", { max: formatScore(max), score: formatPoints(range, { decimals }) });
}

export function ScoreValue({
  className,
  score,
  ...props
}: React.ComponentProps<"span"> & { score: Score }) {
  const scoreLabel = useScoreLabel();

  return (
    <span className={cn("font-mono text-xs whitespace-nowrap tabular-nums", className)} {...props}>
      {scoreLabel(score)}
    </span>
  );
}

/** One width for a list's scores, so the meters before them line up. */
export function useScoresWidth() {
  const scoreLabel = useScoreLabel();

  return (scores: readonly (Score | null)[]) =>
    `${Math.max(0, ...scores.map((score) => (score ? scoreLabel(score).length : 0)))}ch`;
}

/** Where a criterion stands, on one line under its name: its meter and points, or its level. */
export function CriterionStanding({
  className,
  level,
  score,
}: {
  className?: string;
  level: WritingLevel;
  score: Score | null;
}) {
  return (
    <span className={cn("flex h-5 items-center gap-3", className)}>
      {score ? (
        <>
          <ScoreMeter {...score} />
          <ScoreValue className="text-foreground" score={score} />
        </>
      ) : (
        <>
          <LevelCells level={level} />
          <LevelName level={level} />
        </>
      )}
    </span>
  );
}

export function ScoredName({
  level,
  name,
  score,
  scoresWidth,
  stacked,
}: {
  level: WritingLevel;
  name: string;
  score: Score | null;
  scoresWidth: string;
  stacked: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-x-4 gap-y-1.5",
        stacked && "flex-col sm:flex-row sm:items-start sm:justify-between",
      )}
    >
      <h3 className="min-w-0 flex-1 text-sm font-medium text-pretty">{name}</h3>
      <span className="flex h-5 shrink-0 items-center gap-3">
        {score ? (
          <>
            <ScoreMeter {...score} />
            <ScoreValue
              className={cn("sm:text-right", !stacked && "text-right")}
              score={score}
              style={{ minWidth: scoresWidth }}
            />
          </>
        ) : (
          <>
            <LevelCells level={level} />
            <LevelName
              className={cn("sm:justify-items-end", !stacked && "justify-items-end")}
              level={level}
            />
          </>
        )}
      </span>
    </div>
  );
}
