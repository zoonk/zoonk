"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { IRT_SCALE } from "@zoonk/core/exams/scoring/irt";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepDetail, StepHeader, StepTitle, StepTitleNumber } from "../_components/step-card";
import { BandScale } from "./band-scale";
import { useMockScreen } from "./mock-context";
import { useMockNumber, useMockTitle } from "./mock-labels";
import { useMockRange } from "./mock-result-breakdown";
import { useMissedMinimum } from "./mock-result-points";

/** The number a result not scored on a scale leads with, and the one line that names it. */
function useScore(result: MockResult): { caption: string; value: string } {
  const t = useExtracted();
  const number = useMockNumber();

  if (result.points) {
    return {
      caption: t("Points"),
      value: t("{correct} of {total}", {
        correct: number(result.points.earned),
        total: number(result.points.asked),
      }),
    };
  }

  if (result.net) {
    return {
      caption: t("Score out of {max}", { max: String(result.net.max) }),
      value: number(result.net.net),
    };
  }

  return {
    caption: t("Right answers"),
    value: t("{correct} of {total}", {
      correct: number(result.correct),
      total: String(result.total),
    }),
  };
}

function DeltaLine({ result }: { result: MockResult }) {
  const t = useExtracted();
  const number = useMockNumber();
  const current = result.irt?.score ?? result.net?.net ?? null;

  // `previous` measures net answers, never points, so a points headline can't take its delta.
  if (current === null || result.previous === null || result.points) {
    return null;
  }

  const change = Math.round(current - result.previous);

  if (change === 0) {
    return null;
  }

  return (
    <p className="text-muted-foreground flex items-center gap-1.5 font-mono text-xs tabular-nums [&>svg]:size-3.5 [&>svg]:shrink-0">
      {change > 0 ? <TrendingUpIcon aria-hidden="true" /> : <TrendingDownIcon aria-hidden="true" />}
      {change > 0
        ? t("+{change} since the last one", { change: number(change) })
        : t("{change} since the last one", { change: number(change) })}
    </p>
  );
}

/** The header names the mock; its title still says which one the number is for. */
function ScoreTitle({ children }: { children: React.ReactNode }) {
  const title = useMockTitle();
  const { runner } = useMockScreen();

  return (
    <StepTitle>
      <span className="sr-only">{`${title(runner.view)} `}</span>
      {children}
    </StepTitle>
  );
}

/** A score on a scale is a range: drawn as a band on that scale, the wider the less sure. */
function RangeHeading({
  irt,
  result,
}: {
  irt: NonNullable<MockResult["irt"]>;
  result: MockResult;
}) {
  const t = useExtracted();
  const range = useMockRange();

  return (
    <StepHeader className="w-full gap-4">
      <ScoreTitle>
        <BigQuantity className="text-5xl sm:text-6xl">
          {t({
            description:
              'A mock exam\'s estimated score range, like "450–570 estimated": the range large, the word small after it.',
            message: "{range} estimated",
            values: { range: range(irt) },
          })}
        </BigQuantity>
      </ScoreTitle>
      <BandScale
        className="w-full"
        high={irt.high}
        low={irt.low}
        max={IRT_SCALE.max}
        min={IRT_SCALE.min}
        size="page"
      />
      <DeltaLine result={result} />
    </StepHeader>
  );
}

export function ScoreHeading({ result }: { result: MockResult }) {
  const score = useScore(result);
  const missed = useMissedMinimum(result.points);

  if (missed) {
    return (
      <StepHeader>
        <ScoreTitle>
          <span className="text-destructive-text text-balance">{missed.title}</span>
        </ScoreTitle>
        <StepDetail className="text-sm">{missed.line}</StepDetail>
      </StepHeader>
    );
  }

  if (result.irt) {
    return <RangeHeading irt={result.irt} result={result} />;
  }

  return (
    <StepHeader>
      <ScoreTitle>
        <StepTitleNumber>{score.value}</StepTitleNumber>
      </ScoreTitle>
      <StepDetail className="text-sm">{score.caption}</StepDetail>
      <DeltaLine result={result} />
    </StepHeader>
  );
}
