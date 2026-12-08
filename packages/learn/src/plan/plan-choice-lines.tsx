"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { BriefcaseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { AudienceName } from "../_components/audience-mark";
import { useAudienceSectionTitle } from "./plan-audience";
import { usePlanScreen } from "./plan-context";
import { usePickedNames } from "./use-picked-names";

function PlanChoiceLine({
  choice,
  className,
  onChange,
}: {
  choice: ExamChoiceView;
  className?: string;
  onChange: () => void;
}) {
  const t = useExtracted();
  const id = useId();
  const picked = usePickedNames(choice);

  if (!picked) {
    return null;
  }

  return (
    <p className={cn("text-muted-foreground text-sm", className)} data-slot="plan-choice-line">
      <span id={id}>{t("{group}: {option}", { group: choice.group, option: picked })}</span>
      <span aria-hidden="true">{"\u00A0·\u00A0"}</span>
      <Button aria-describedby={id} onClick={onChange} variant="link">
        {t("Change")}
      </Button>
    </p>
  );
}

/** Which option of each exam choice the plan follows. */
export function PlanChoiceLines({
  choices,
  className,
  onChange,
}: {
  choices: ExamChoiceView[];
  className?: string;
  onChange: () => void;
}) {
  return choices.map((choice) => (
    <PlanChoiceLine choice={choice} className={className} key={choice.group} onChange={onChange} />
  ));
}

/** Lessons written for professionals, said where the plan is first shown, with the way to change it. */
export function PlanAudienceLine({ onChange }: { onChange: () => void }) {
  const t = useExtracted();
  const id = useId();
  const audience = usePlanScreen().goal.audience;
  const sectionTitle = useAudienceSectionTitle();

  if (audience?.built !== "practitioner") {
    return null;
  }

  return (
    <p
      className="text-muted-foreground flex items-center gap-1 text-sm"
      data-slot="plan-choice-line"
    >
      <BriefcaseIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>
        <AudienceName audience="practitioner" />
        <span aria-hidden="true">{"\u00A0·\u00A0"}</span>
        <Button aria-describedby={id} onClick={onChange} variant="link">
          {t("Change")}
        </Button>
        <span className="sr-only" id={id}>
          {sectionTitle}
        </span>
      </span>
    </p>
  );
}
