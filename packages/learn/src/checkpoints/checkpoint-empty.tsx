"use client";

import { ListXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";

export function NoVerdictStep() {
  const t = useExtracted();

  return (
    <StepCard>
      <ListXIcon aria-hidden="true" className="text-muted-foreground size-6" />

      <StepHeader>
        <StepTitle>{t("The questions were removed")}</StepTitle>
        <StepDetail>
          {t({
            description:
              "Every question of a fight was removed before the first answer: “this one” is the fight, not a question.",
            message: "You hadn’t answered any yet, so this one isn’t scored. Nothing is lost.",
          })}
        </StepDetail>
      </StepHeader>
    </StepCard>
  );
}
