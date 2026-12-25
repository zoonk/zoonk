"use client";

import { LightbulbIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Eyebrow } from "../../_components/eyebrow";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";

export function FocusStep({
  evidence,
  tip,
  title,
}: {
  evidence: string;
  tip: string;
  title: string;
}) {
  const t = useExtracted();

  return (
    <>
      <StepCard>
        <StepHeader>
          <Eyebrow>{t("Work on this first")}</Eyebrow>
          <StepTitle>{title}</StepTitle>
          <StepDetail>{evidence}</StepDetail>
        </StepHeader>
      </StepCard>

      <p className="text-muted-foreground text-compact flex items-start gap-2 leading-relaxed [&>svg]:mt-0.75 [&>svg]:size-3.5 [&>svg]:shrink-0">
        <LightbulbIcon aria-hidden="true" />
        <span>{tip}</span>
      </p>
    </>
  );
}
