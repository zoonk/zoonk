"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockScoreNotes } from "@zoonk/core/exams/mocks/mock-view-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { TrendingUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowTitle,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import {
  StepDetail,
  StepHeader,
  StepRows,
  StepTitle,
  StepTitleNumber,
} from "../_components/step-card";
import { FactSegments } from "../_components/task-meta";
import { BandScale } from "./band-scale";
import { useMockNumber } from "./mock-labels";
import { useMockRange } from "./mock-result-breakdown";
import { ObjectiveMeter, TestRows, useMinimumLine, useRawPoints } from "./mock-result-points";
import { ResultSection } from "./mock-result-section";
import { toTestRows } from "./mock-result-test-rows";

type Counts = MockScoreNotes["counts"];

/** `minimum` only beside a score in the points it's set in. */
function useScore({ counts, result }: { counts: Counts; result: MockResult }): {
  caption: string;
  minimum?: string | null;
  value: string;
} {
  const t = useExtracted();
  const number = useMockNumber();
  const minimumLine = useMinimumLine();
  const raw = useRawPoints();

  if (result.points && counts !== "rightAnswers") {
    return {
      caption: counts === "rawPoints" ? raw : t("Points"),
      minimum: result.points.minimum && minimumLine(result.points.minimum),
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

/** What the learner gained since their last mock exam; a lower score says nothing. */
function DeltaLine({ result }: { result: MockResult }) {
  const t = useExtracted();
  const number = useMockNumber();
  const current = result.net?.net ?? null;

  // `previous` measures net answers, never points, so a points headline can't take its delta.
  if (current === null || result.previous === null || result.points) {
    return null;
  }

  const change = Math.round(current - result.previous);

  if (change <= 0) {
    return null;
  }

  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-sm tabular-nums [&>svg]:size-3.5 [&>svg]:shrink-0">
      <TrendingUpIcon aria-hidden="true" />
      {t("+{change} since the last one", { change: number(change) })}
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
  examName,
  objective,
  irt,
  result,
  title,
}: {
  examName?: string | null;
  objective: string | null;
  irt: NonNullable<MockResult["irt"]>;
  result: MockResult;
  title: string;
}) {
  const t = useExtracted();
  const range = useMockRange();
  const number = useMockNumber();
  const previous = !result.points && !result.net ? result.previous : null;
  const gain = previous === null ? 0 : Math.round(irt.score - previous);

  return (
    <StepHeader className="@container w-full gap-4">
      <ScoreTitle title={title}>
        <BigQuantity className="text-[min(3rem,16cqw)] sm:text-[min(3.75rem,16cqw)]">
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
        previous={gain > 0 ? previous : null}
        size="page"
      />
      {previous !== null && gain > 0 && (
        <p className="flex items-center gap-1.5 text-sm tabular-nums">
          <span aria-hidden="true" className="bg-foreground h-3 w-[2px] shrink-0" />
          <span>
            {t("Your last mock exam")} {number(previous)}
          </span>
          <span className="text-success">{`+${number(gain)}`}</span>
        </p>
      )}
      {objective && <StepDetail>{objective}</StepDetail>}
      <Collapsible className="w-full">
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ListRowTitle>
            {[examName, t("How the score works")].filter(Boolean).join(" · ")}
          </ListRowTitle>
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <p className="text-muted-foreground text-sm">
            {t(
              "The estimate uses the difficulty of the questions you answered. Getting them all right can still leave room for a higher score on a harder test.",
            )}
          </p>
        </CollapsibleContent>
      </Collapsible>
    </StepHeader>
  );
}

export function ScoreTests({
  counts,
  result,
  total,
}: {
  counts: Counts;
  result: MockResult;
  total?: MockScoreNotes["total"];
}) {
  const raw = useRawPoints();
  const points = result.points;

  if (!points?.written?.length) {
    return null;
  }

  const rows = toTestRows(points).filter(
    (row) => (!result.irt && total) || (row.name && row.met === false),
  );

  const tests = (
    <StepRows>
      <TestRows rows={rows} single={points.parts.length === 0} summary written={points.written} />
    </StepRows>
  );

  return total && counts === "rawPoints" ? (
    <ResultSection rows title={raw}>
      {tests}
    </ResultSection>
  ) : (
    tests
  );
}

function useObjectiveLabel(points: MockResult["points"]) {
  const t = useExtracted();

  if (!points?.written?.length) {
    return null;
  }

  return points.parts.length > 1 ? t("Objective tests together") : t("Objective test");
}

export function ScoreHeading({
  counts,
  examName,
  result,
  scale,
  title,
  total,
}: {
  total?: MockScoreNotes["total"];
  examName?: string | null;
  counts: Counts;
  scale?: MockScoreNotes["scale"];
  result: MockResult;
  title: string;
}) {
  const score = useScore({ counts, result });
  const t = useExtracted();
  const number = useMockNumber();
  const range = useMockRange();

  const objective = useObjectiveLabel(result.points);

  if (result.irt) {
    return (
      <RangeHeading
        examName={examName}
        irt={result.irt}
        result={result}
        title={title}
        objective={objective}
      />
    );
  }

  const converted =
    scale && scale.score !== null
      ? t("{correct} of {total}", {
          correct: scale.range ? range(scale.range) : number(scale.score),
          total: number(scale.max),
        })
      : null;

  const combined = objective && total;

  const headline = combined
    ? (converted ??
      t("{correct} of {total}", { correct: range(combined), total: number(combined.max) }))
    : score.value;

  const facts = combined
    ? [
        t("The full exam"),
        t("Estimated score"),
        !converted && counts === "rawPoints" && score.caption,
      ]
    : [objective, score.caption, score.minimum];

  return (
    <StepHeader>
      <ScoreTitle title={title}>
        <StepTitleNumber>{headline}</StepTitleNumber>
      </ScoreTitle>
      {!combined && objective && score.minimum && result.points && (
        <ObjectiveMeter
          earned={result.points.earned}
          max={result.points.asked}
          minimum={result.points.minimum}
        />
      )}
      <StepDetail className="text-sm">
        <FactSegments facts={facts} />
      </StepDetail>
      {!combined && converted && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-muted-foreground text-sm">{t("Estimated score")}</span>
          <span className="text-xl font-semibold tabular-nums">{converted}</span>
        </div>
      )}
      <DeltaLine result={result} />
    </StepHeader>
  );
}
