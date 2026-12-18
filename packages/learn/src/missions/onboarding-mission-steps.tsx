"use client";

import { type OnboardingMissionKey } from "@zoonk/core/onboarding-missions/catalog";
import { type StepOpens } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { Button } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import {
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { LearnLink } from "../learn-link";
import {
  type OnboardingMission as Mission,
  type OnboardingMissionLinks,
  type OnboardingMissionStep as Step,
} from "./onboarding-mission-links";
import { STEP_ICON, useBlockedWords, useStepName } from "./onboarding-mission-words";

function StepMark({ step }: { step: Step }) {
  const Icon = STEP_ICON[step.key];

  if (step.state === "done") {
    return (
      <span className="bg-brain text-background flex size-6 items-center justify-center rounded-full">
        <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      </span>
    );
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
  const [pending, startTransition] = useTransition();
  const className = cn(tinted && "bg-brain/10 hover:bg-brain/15 font-semibold");

  if (opens.kind === "stop") {
    return (
      <ListRowButton
        aria-busy={pending || undefined}
        className={className}
        onClick={() =>
          startTransition(async () => {
            await safeAsync(() => links.openStop({ goalId: opens.goalId, stopKey: opens.stopKey }));
          })
        }
      >
        {children}
      </ListRowButton>
    );
  }

  return (
    <LearnLink
      className={cn(
        "hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex min-h-12 items-center gap-3 rounded-xl px-3 outline-none focus-visible:ring-[3px]",
        className,
      )}
      href={links.hrefOf(opens)}
    >
      {children}
      <RowChevron />
    </LearnLink>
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

export function MissionBar({ mission }: { mission: Mission }) {
  return (
    <span aria-hidden="true" className="flex gap-1.5">
      {mission.steps.map((step, index) => (
        <span
          className={cn("h-2 flex-1 rounded-full", index < mission.done ? "bg-brain" : "bg-muted")}
          key={step.key}
        />
      ))}
    </span>
  );
}
