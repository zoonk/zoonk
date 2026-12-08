"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockScoreNotes } from "@zoonk/core/exams/mocks/mock-view-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepDetail, StepHeader, StepTitle, StepTitleNumber } from "../_components/step-card";
import { BandScale } from "./band-scale";
import { useMockNumber } from "./mock-labels";
import { useMockRange } from "./mock-result-breakdown";
import { useMissedMinimum } from "./mock-result-points";

type Counts = MockScoreNotes["counts"];

function useScore({ counts, result }: { counts: Counts; result: MockResult }): {
  caption: string;
  value: string;
} {
  const t = useExtracted();
  const number = useMockNumber();

  if (result.points && counts !== "rightAnswers") {
    return {
      caption:
        counts === "rawPoints"
          ? t({
              description:
                "Caption under a mock exam's score, like 16 of 28, for an exam that converts these points to another scale afterward (ЕГЭ's primary points, a SAT raw score).",
              message: "Raw points",
            })
          : t("Points"),
      value: t("{correct} of {total}", {
        correct: number(result.points.earned),
        total: number(result.points.asked),
      }),
    };
  }

  if (result.net) {
    return {
      caption: t("Score out of {max}", { max: number(result.net.max) }),
      value: number(result.net.net),
    };
  }

  return {
    caption: t({
      description: "[raw-count] The number of correct answers out of the total on a mock exam.",
      id: "mockRightAnswerCount",
      message: "Right answers",
    }),
    value: t("{correct} of {total}", {
      correct: number(result.correct),
      total: number(result.total),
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

function ScoreTitle({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <StepTitle>
      <span className="sr-only">{`${title} `}</span>
      {children}
    </StepTitle>
  );
}

function RangeHeading({
  irt,
  result,
  title,
}: {
  irt: NonNullable<MockResult["irt"]>;
  result: MockResult;
  title: string;
}) {
  const t = useExtracted();
  const range = useMockRange();

  return (
    <StepHeader className="w-full gap-4">
      <ScoreTitle title={title}>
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
        max={irt.scale.max}
        min={irt.scale.min}
        size="page"
      />
      <DeltaLine result={result} />
    </StepHeader>
  );
}

export function ScoreHeading({
  counts,
  result,
  title,
}: {
  counts: Counts;
  result: MockResult;
  title: string;
}) {
  const score = useScore({ counts, result });
  const missed = useMissedMinimum(result.points);

  if (missed) {
    return (
      <StepHeader>
        <ScoreTitle title={title}>
          <span className="text-destructive-text text-balance">{missed.title}</span>
        </ScoreTitle>
        <StepDetail className="text-sm">{missed.line}</StepDetail>
      </StepHeader>
    );
  }

  if (result.irt) {
    return <RangeHeading irt={result.irt} result={result} title={title} />;
  }

  return (
    <StepHeader>
      <ScoreTitle title={title}>
        <StepTitleNumber>{score.value}</StepTitleNumber>
      </ScoreTitle>
      <StepDetail className="text-sm">{score.caption}</StepDetail>
      <DeltaLine result={result} />
    </StepHeader>
  );
}
