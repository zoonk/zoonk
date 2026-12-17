"use client";

import { ButtonSkeleton } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListRowContent, ListRowDescription, ListRowTitle } from "../_components/list-group";
import { StepDots } from "../_components/step-dots";
import { TASK_MAIN_ACTION_CLASS } from "../_components/task-layout";
import { CHOICE_GROUP_CLASS } from "./choice-styles";
import { GoalEntrySubmit } from "./entry/goal-entry-submit";
import { SendingGoal } from "./entry/understanding-wait";
import { OnboardingHowItWorks } from "./how-it-works";
import { BAR_MIDDLE_CLASS } from "./onboarding-bar";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingTitle,
} from "./onboarding-frame";
import { OnboardingRailProvider } from "./onboarding-rail";
import { StartOverMenuSkeleton } from "./start-over-menu";
import { StepLoading } from "./steps/step-parts";

const LESSON_ROWS = 3;

const ROW_WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3", "w-3/4"];

function RowsSkeleton({ rows, twoLines = false }: { rows: number; twoLines?: boolean }) {
  return (
    <div className="flex flex-col [&>*+*]:border-t">
      {Array.from({ length: rows }, (_, index) => (
        <div
          className={cn("flex flex-col justify-center gap-1.5", twoLines ? "min-h-14" : "min-h-11")}
          key={index}
        >
          <Skeleton className={cn("h-3.5", ROW_WIDTHS[index % ROW_WIDTHS.length])} />
          {twoLines && <Skeleton className="h-3 w-1/4" />}
        </div>
      ))}
    </div>
  );
}

function RailSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="mt-4 h-3 w-24" />
      <RowsSkeleton rows={3} />
    </div>
  );
}

function HeadingSkeleton() {
  return (
    <OnboardingHeading>
      <Skeleton className="h-16.5 w-4/5 sm:h-8.25" />
      <Skeleton className="mt-1 h-5 w-3/5" />
    </OnboardingHeading>
  );
}

export function StartEntrySkeleton() {
  const t = useExtracted();

  return (
    <OnboardingRailProvider rail={<RailSkeleton />}>
      <OnboardingFrame>
        <OnboardingColumn aria-busy="true" bar={<GoalEntrySubmit disabled pinned />}>
          <OnboardingHeading>
            <OnboardingTitle>{t("What’s your goal?")}</OnboardingTitle>
          </OnboardingHeading>

          <Skeleton className="@container w-full px-3 py-2">
            <div className="h-24 @xl:h-11" />
          </Skeleton>

          <div className="flex flex-col gap-1">
            <Skeleton className="h-3 w-20" />
            <RowsSkeleton rows={LESSON_ROWS} twoLines />
          </div>
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}

export function StartSentGoal({
  goal,
  hasAccount,
  sentAt,
  onBack,
}: {
  goal: string;
  hasAccount: boolean;
  sentAt: number;
  onBack: () => void;
}) {
  return (
    <OnboardingRailProvider rail={<OnboardingHowItWorks hasAccount={hasAccount} />}>
      <OnboardingFrame bar={{ onBack }}>
        <SendingGoal goal={goal} since={sentAt} />
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}

export function StartWaitSkeleton() {
  return (
    <OnboardingRailProvider rail={<RailSkeleton />}>
      <OnboardingFrame>
        <OnboardingColumn aria-busy="true">
          <Skeleton className="h-11 w-3/5 self-end rounded-xl rounded-br-sm" />

          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <HeadingSkeleton />
              <Skeleton className="h-4 w-full" />
            </div>

            <div className="flex flex-col gap-2.5">
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-5 w-1/3" />
            </div>
          </div>
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}

/** A step's bar holds one main action, so the skeleton holds its place. */
function StepActionSkeleton() {
  const t = useExtracted();

  return (
    <OnboardingActions>
      <ButtonSkeleton className={TASK_MAIN_ACTION_CLASS} size="xl">
        {t("Continue")}
      </ButtonSkeleton>
    </OnboardingActions>
  );
}

function LevelSkeleton() {
  const t = useExtracted();

  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <OnboardingHeading>
        <Skeleton className="h-5.5 w-40 rounded-sm" data-slot="onboarding-subject" />
        <OnboardingTitle className="relative">
          <span className="invisible">{t("How much do you already know?")}</span>
          <Skeleton as="span" className="absolute inset-y-1 left-0 w-4/5" />
        </OnboardingTitle>
      </OnboardingHeading>
      <div className={CHOICE_GROUP_CLASS}>
        {ROW_WIDTHS.map((width) => (
          <div className="flex items-center gap-3" key={width}>
            <span className="hidden w-5 pointer-fine:block" />
            <ListRowContent>
              <ListRowTitle>
                <Skeleton as="span" className={cn("my-1 h-3", width)} />
              </ListRowTitle>
              <ListRowDescription>
                <Skeleton as="span" className="my-1 h-2 w-1/3" />
              </ListRowDescription>
            </ListRowContent>
            <Skeleton className="size-4 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function StepsSkeleton() {
  return (
    <OnboardingRailProvider rail={<RailSkeleton />}>
      <OnboardingFrame
        bar={{
          backDisabled: true,
          end: <StartOverMenuSkeleton />,
          middle: (
            <div aria-hidden="true" className={BAR_MIDDLE_CLASS}>
              <StepDots className={BAR_MIDDLE_CLASS} current={-1} total={5} />
            </div>
          ),
          onBack: () => null,
        }}
      >
        <OnboardingColumn aria-busy="true" bar={<StepActionSkeleton />}>
          <LevelSkeleton />
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}

/** The test reads itself in the browser, so its page waits in the shape that read shows first. */
export function FocusTestSkeleton() {
  return (
    <OnboardingFrame>
      <StepLoading />
    </OnboardingFrame>
  );
}
