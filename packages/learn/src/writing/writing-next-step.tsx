"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Eyebrow } from "../_components/eyebrow";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { ESSAY_QUOTE_CLASS } from "../essay/essay-labels";
import { useExampleLine } from "./writing-labels";

function NextStepTitle({ children, hasScore }: { children: string; hasScore: boolean }) {
  return hasScore ? <h2 className="text-title">{children}</h2> : <StepTitle>{children}</StepTitle>;
}

/** Every criterion complete and every line read: there's no next step, so no chip says there is. */
export function NothingLeftComment({ hasScore }: { hasScore: boolean }) {
  const t = useExtracted();

  return (
    <StepCard>
      <StepHeader>
        <NextStepTitle hasScore={hasScore}>{t("Nothing left to work on")}</NextStepTitle>
        <StepDetail>{t("Every criterion is complete.")}</StepDetail>
      </StepHeader>
    </StepCard>
  );
}

/** The one thing to work on: the same card for every rubric's result. */
export function NextStepCard({
  example,
  hasScore = false,
  quote,
  text,
  title,
}: {
  example: string | null | undefined;
  hasScore?: boolean;
  quote: string | null | undefined;
  text?: string;
  title: string;
}) {
  const t = useExtracted();
  const exampleLine = useExampleLine();

  return (
    <StepCard className="items-stretch">
      <StepHeader>
        <Eyebrow>{t("Next step")}</Eyebrow>
        <NextStepTitle hasScore={hasScore}>{title}</NextStepTitle>
      </StepHeader>

      {quote && (
        <blockquote className={cn(ESSAY_QUOTE_CLASS, "border-warning italic")}>{quote}</blockquote>
      )}
      {text && <p className="text-pretty">{text}</p>}
      {example && (
        <p className="text-muted-foreground text-sm text-pretty">{exampleLine(example)}</p>
      )}
    </StepCard>
  );
}
