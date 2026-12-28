"use client";

import { type OnboardingMissionKey } from "@zoonk/core/onboarding-missions/catalog";
import { type StepOpens } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StepStartRow } from "../_components/step-open-failed";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { NEXT_STEP_CLASS, StepDoneMark, StepLink } from "./mission-step-parts";
import {
  type OnboardingMission as Mission,
  type OnboardingMissionLinks,
  type OnboardingMissionStep as Step,
} from "./onboarding-mission-links";
import { STEP_ICON, useBlockedWords, useStepName } from "./onboarding-mission-words";

function StepMark({ step }: { step: Step }) {
  const Icon = STEP_ICON[step.key];

  if (step.state === "done") {
    return <StepDoneMark />;
  }

  return <Icon aria-hidden="true" className={cn("size-5", step.blockedBy && "opacity-60")} />;
}

function StepOpen({
  children,
  links,
  opens,
  tinted,
}: {
  children: React.ReactNode;
  links: OnboardingMissionLinks;
  opens: StepOpens;
  tinted: boolean;
}) {
  const target = links.targetOf(opens);

  if (typeof target === "function") {
    return (
      <StepStartRow className={cn(tinted && NEXT_STEP_CLASS)} start={target}>
        {children}
      </StepStartRow>
    );
  }

  return (
    <StepLink href={target} isNext={tinted}>
      {children}
    </StepLink>
  );
}

export function StepRow({
  buddy,
  isNext,
  links,
  mission,
  onRestore,
  onSkip,
  step,
}: {
  buddy: LearnBuddy | null;
  isNext: boolean;
  links: OnboardingMissionLinks;
  mission: OnboardingMissionKey;
  /** Set on a step skipped alone, which comes back from its row; a skipped mission comes back whole. */
  onRestore: (() => void) | null;
  /** Set while the learner is choosing a step to skip. */
  onSkip: ((step: Step) => void) | null;
  step: Step;
}) {
  const t = useExtracted();
  const stepName = useStepName(buddy);
  const blocked = useBlockedWords();
  const name = stepName(step.key);

  const face = (
    <>
      <ListRowLeading className={cn("w-6", isNext && "text-brain")}>
        <StepMark step={step} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle
          className={cn(
            "text-base",
            step.state !== "open" && "text-muted-foreground font-normal",
            step.blockedBy && "text-muted-foreground",
          )}
        >
          {name}
        </ListRowTitle>
      </ListRowContent>
    </>
  );

  if (step.state === "open" && onSkip) {
    return (
      <ListRow className="gap-3">
        {face}
        <Button onClick={() => onSkip(step)} size="sm" variant="outline">
          {t("Skip")}
        </Button>
      </ListRow>
    );
  }

  if (step.state === "open" && step.opens) {
    return (
      <StepOpen links={links} opens={step.opens} tinted={isNext}>
        {face}
      </StepOpen>
    );
  }

  return (
    <ListRow className="gap-3" data-state={step.state}>
      {face}
      {step.state === "skipped" && onRestore && (
        <Button className="-my-2" onClick={onRestore} size="sm" variant="ghost">
          {t("Bring back")}
        </Button>
      )}
      {step.state === "skipped" && !onRestore && (
        <ListRowTrailing className="text-muted-foreground font-sans text-sm">
          {t("Skipped")}
        </ListRowTrailing>
      )}
      {step.state === "open" && step.blockedBy && (
        <ListRowTrailing className="text-muted-foreground flex items-center gap-2 font-sans text-sm">
          {blocked(step.blockedBy, mission)}
          <LockIcon aria-hidden="true" className="size-4" />
        </ListRowTrailing>
      )}
    </ListRow>
  );
}
