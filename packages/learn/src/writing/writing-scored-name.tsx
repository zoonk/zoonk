"use client";

import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatScore } from "../essay/essay-labels";
import {
  LEVEL_CELLS,
  LEVEL_CELL_COUNT,
  type WritingLevel,
  useFormatPointsRange,
  useLevelName,
} from "./writing-labels";

export type Score = { decimals?: number; max: number; range: { high: number; low: number } };

/** A name this long leaves no room for its score beside it on a phone. */
export const LONG_NAME = 32;

/** The points: what's sure in full, what the range leaves open in light. */
function ScoreMeter({ max, range }: Score) {
  const low = Math.min(1, range.low / max);
  const high = Math.min(1, range.high / max);

  return (
    <MeterParts className="w-16 shrink-0 sm:w-20">
      {low > 0 && <MeterPart className="bg-foreground" weight={low} />}
      {high > low && <MeterPart className="bg-foreground/30" weight={high - low} />}
      {high < 1 && <MeterPart weight={1 - high} />}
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

function useScoreLabel() {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const formatPoints = useFormatPointsRange();

  return ({ decimals, max, range }: Score) =>
    t("{score} of {max}", { max: formatScore(max), score: formatPoints(range, { decimals }) });
}

/** One width for a list's scores, so the meters before them line up. */
export function useScoresWidth() {
  const scoreLabel = useScoreLabel();

  return (scores: readonly (Score | null)[]) =>
    `${Math.max(0, ...scores.map((score) => (score ? scoreLabel(score).length : 0)))}ch`;
}

/** What was marked, then what it got: beside its name, or under it where one name of the list is long. */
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
  const levelName = useLevelName();
  const scoreLabel = useScoreLabel();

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
            <span
              className={cn(
                "font-mono text-xs whitespace-nowrap tabular-nums sm:text-right",
                !stacked && "text-right",
              )}
              style={{ minWidth: scoresWidth }}
            >
              {scoreLabel(score)}
            </span>
          </>
        ) : (
          <>
            <LevelCells level={level} />
            <span className="text-muted-foreground text-xs">{levelName(level)}</span>
          </>
        )}
      </span>
    </div>
  );
}
