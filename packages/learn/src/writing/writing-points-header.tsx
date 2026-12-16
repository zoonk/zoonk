"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { Eyebrow } from "../_components/eyebrow";
import {
  LabeledStepTitle,
  StepCard,
  StepDetail,
  StepHeader,
  StepRow,
  StepRows,
  StepTitle,
} from "../_components/step-card";
import { ESSAY_QUOTE_CLASS } from "../essay/essay-labels";
import { useMinimumLine } from "../exam/use-subject-score";
import { getMinimumShare } from "./minimum-points";
import { MinimumLegend, PointsMeter, PointsReadout } from "./points-readout";
import { useFormatPointsRange } from "./writing-labels";

type Points = Extract<WritingResult, { kind: "points" }>;

function PartMinimum({
  answerMax,
  part,
  name,
}: {
  answerMax: number;
  name: WritingPrompt["part"];
  part: NonNullable<WritingPrompt["partMinimum"]>;
}) {
  const minimum = useMinimumLine()(part);
  const label = [name, minimum].filter(Boolean).join(FACT_SEPARATOR);

  return part.max === answerMax ? (
    <MinimumLegend>{label}</MinimumLegend>
  ) : (
    <p className="text-muted-foreground text-xs">{label}</p>
  );
}

function ScoreHeader({
  children,
  firstDraft,
}: {
  children: React.ReactNode;
  firstDraft?: WritingResult;
}) {
  const t = useExtracted();
  const detailId = useId();
  const titleId = useId();
  const first = firstDraft?.kind === "points" ? firstDraft : null;

  if (first || firstDraft?.zeroReason) {
    return (
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <StepHeader>
          <Eyebrow>{t("First draft")}</Eyebrow>
          <PointsReadout
            decimals={first?.decimals}
            max={first?.max}
            range={first?.total ?? { high: 0, low: 0 }}
          />
        </StepHeader>
        <StepHeader>
          <LabeledStepTitle label={t("After feedback")}>{children}</LabeledStepTitle>
        </StepHeader>
      </div>
    );
  }

  return (
    <StepHeader>
      <StepTitle aria-labelledby={`${detailId} ${titleId}`} id={titleId}>
        {children}
      </StepTitle>
      <StepDetail className="text-sm" id={detailId}>
        {t("Estimated score")}
      </StepDetail>
    </StepHeader>
  );
}

/** The rule in the notice's words, then the passage it was found in. */
function ZeroRule({ quote, reason }: { quote?: string; reason: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-pretty" role="note">
        {reason}
      </p>
      {quote && (
        <blockquote className={cn(ESSAY_QUOTE_CLASS, "text-muted-foreground border-border italic")}>
          {quote}
        </blockquote>
      )}
    </div>
  );
}

/**
 * An answer graded in levels that breaks one of the exam's zero rules: the zero, then the rule in
 * the notice's words. With no scale, the zero stands alone.
 */
export function ZeroHeader({
  firstDraft,
  quote,
  reason,
}: {
  firstDraft?: WritingResult;
  quote?: string;
  reason: string;
}) {
  return (
    <StepCard className="items-stretch">
      <ScoreHeader firstDraft={firstDraft}>
        <PointsReadout range={{ high: 0, low: 0 }} />
      </ScoreHeader>
      <ZeroRule quote={quote} reason={reason} />
    </StepCard>
  );
}

/** The total as a range on the question's scale, then what it's made of, so the parts never contradict it. */
export function PointsHeader({
  firstDraft,
  grade,
  prompt,
}: {
  firstDraft?: WritingResult;
  grade: Points;
  prompt: WritingPrompt;
}) {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const minimum = prompt.partMinimum;

  return (
    <StepCard className="items-stretch">
      <ScoreHeader firstDraft={firstDraft}>
        <PointsReadout decimals={grade.decimals} max={grade.max} range={grade.total} />
      </ScoreHeader>

      <div className="flex flex-col gap-3">
        <PointsMeter
          max={grade.max}
          minimumShare={minimum?.max === grade.max ? getMinimumShare(minimum) : null}
          range={grade.total}
        />
        {minimum && <PartMinimum answerMax={grade.max} name={prompt.part} part={minimum} />}
      </div>

      {grade.zeroReason ? (
        <ZeroRule quote={grade.zeroQuote} reason={grade.zeroReason} />
      ) : (
        grade.deduction.high > 0 && (
          <StepRows>
            <StepRow>
              <span className="min-w-0 flex-1">{t("Content")}</span>
              <span className="font-mono text-xs tabular-nums">
                {formatRange(grade.content, { decimals: grade.decimals })}
              </span>
            </StepRow>
            <StepRow>
              <span className="min-w-0 flex-1">{t("Language errors")}</span>
              <span className="font-mono text-xs tabular-nums">
                {formatRange(grade.deduction, { kind: "deduction" })}
              </span>
            </StepRow>
          </StepRows>
        )
      )}
    </StepCard>
  );
}
