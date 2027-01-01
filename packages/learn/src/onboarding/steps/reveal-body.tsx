"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { SignpostIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { StepOpenFailed } from "../../_components/step-open-failed";
import { StopRow, StopRows } from "../../_components/stop-row";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { useSetProgressText } from "../../_components/use-set-progress-text";
import { type GoalNextStudy, getSetLine } from "../../session/set-stops";
import { type OpenStop, type RevealedPlan } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { useOnboardingSection } from "../onboarding-host";
import { OnboardingRailSection } from "../onboarding-rail";
import { RevealPathParts, RevealPathRow } from "./reveal-path";
import { keepShownStops } from "./reveal-stops";

const PREPARING_STOPS: readonly LineStop[] = [
  { kind: "lesson", state: "next" },
  { kind: "lesson", state: "later" },
  { kind: "lesson", state: "later" },
];

type FirstSet = { next: GoalNextStudy; stop: GoalStop };

/** The first block with the stop Start opens; null while its lessons are being chosen. */
export function getFirstSet(next: RevealedPlan["next"]): FirstSet | null {
  if (next?.status !== "study") {
    return null;
  }

  const stop = next.block.stops.find(({ key }) => key === next.nextKey);
  return stop ? { next, stop } : null;
}

/** The plan is ready, so its next stop shows its own mark; a lesson still being written says so on its row. */
function FirstSetLine({ next }: FirstSet) {
  const progressText = useSetProgressText();

  return (
    <StopsLine
      label={progressText(next.block.stops)}
      onward
      state="ready"
      stops={getSetLine({ next })}
    />
  );
}

function useShownNext(read: RevealedPlan["next"]): RevealedPlan["next"] {
  const [shown, setShown] = useState(read);
  const next = keepShownStops(shown, read);

  if (next !== shown && shown?.status !== "study") {
    setShown(next);
  }

  return next;
}

function PreparingLine() {
  const t = useExtracted();

  return <StopsLine label={t("Getting ready…")} onward state="waiting" stops={PREPARING_STOPS} />;
}

/** The line of stops already shows the ones done, such as a first lesson finished before the plan. */
function isAhead({ status }: GoalStop): boolean {
  return status !== "done" && status !== "known";
}

function FirstSetRows({
  next,
  onStart,
  stop: startStop,
}: FirstSet & { onStart: () => Promise<boolean> }) {
  const t = useExtracted();
  const titleId = useId();
  const isUntouched = next.block.stops[0]?.key === startStop.key;

  return (
    <PageSection aria-labelledby={titleId} data-slot="first-set">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>
          {isUntouched
            ? t({
                description:
                  "Over the first few lessons of a plan that was just made, the first one highlighted.",
                message: "Start here",
              })
            : t("Up next")}
        </PageSectionTitle>
      </PageSectionHeader>

      <StopRows>
        {next.block.stops
          .filter(isAhead)
          .map((stop) =>
            stop.key === startStop.key ? (
              <StopRow
                current="tile"
                key={stop.key}
                open={{ start: onStart }}
                stop={{ ...stop, summary: null }}
              />
            ) : (
              <StopRow key={stop.key} stop={stop} />
            ),
          )}
      </StopRows>
    </PageSection>
  );
}

function FirstSetSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="-mx-bleed h-13 rounded-xl" />
      <div className="flex flex-col [&>*+*]:border-t">
        {PREPARING_STOPS.slice(1).map((_, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Skeleton rows are positions.
          <div className="flex h-11 items-center" key={index}>
            <Skeleton className="h-3.5 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

type StartFailure = "openFailed" | "saveFailed";

/** One start at a time, from the tile or the bar. Start ends the reveal before it opens anything. */
function useStart({
  first,
  goalId,
  markRevealed,
  openStop,
  toLearn,
}: {
  first: FirstSet | null;
  goalId: string;
  markRevealed: () => Promise<boolean>;
  openStop: OpenStop;
  toLearn: () => void;
}) {
  const starting = useRef(false);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<StartFailure | null>(null);

  const open = async (): Promise<StartFailure | "opened"> => {
    const saved = await untilNavigation(markRevealed());

    if (saved === LEFT) {
      return "opened";
    }

    if (!saved) {
      return "saveFailed";
    }

    if (!first) {
      toLearn();
      return "opened";
    }

    const opened = await openStop({ goalId, stopKey: first.stop.key });

    return opened ? "opened" : "openFailed";
  };

  const start = async () => {
    if (starting.current) {
      return;
    }

    starting.current = true;
    setFailure(null);
    const { data: outcome } = await safeAsync(open);
    setFailure(outcome === "opened" ? null : (outcome ?? "openFailed"));
    starting.current = false;
  };

  return {
    failure,
    pending,
    /** The bar says what failed, so the tile never says it again. */
    startFromTile: async () => {
      await start();
      return true;
    },
    startNow: () => startTransition(start),
  };
}

function HowItWorksRow({ onOpen }: { onOpen: () => void }) {
  const t = useExtracted();

  return (
    <ListRowButton onClick={onOpen}>
      <ListRowIcon>
        <SignpostIcon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "[how-it-works] Opens a few drawings that tell how the learner's study plan works.",
              message: "How it works",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </ListRowButton>
  );
}

/**
 * The plan's first screen: its first block as a line of stops, the block's lessons with the one Start
 * opens highlighted, and what the rest of the plan holds behind one row (beside the column from
 * 72rem).
 */
export function RevealBody({
  goalId,
  goalName,
  markRevealed,
  onHowItWorks,
  onTailor,
  openStop,
  revealed,
  toLearn,
}: {
  goalId: string;
  goalName: string;
  markRevealed: () => Promise<boolean>;
  /** Opens the story of how the plan works, for a learner who hasn't reached its end. */
  onHowItWorks?: () => void;
  onTailor?: () => void;
  openStop: OpenStop;
  revealed: RevealedPlan;
  toLearn: () => void;
}) {
  const t = useExtracted();
  const pathTitleId = useId();
  const embedded = useOnboardingSection();
  const { stages } = revealed.plan;
  const hasPath = stages.length > 0;
  const next = useShownNext(revealed.next);
  const first = getFirstSet(next);
  const preparing = next?.status === "preparing";

  const { failure, pending, startFromTile, startNow } = useStart({
    first,
    goalId,
    markRevealed,
    openStop,
    toLearn,
  });

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions
          failed={failure === "saveFailed"}
          note={failure === "openFailed" && <StepOpenFailed />}
        >
          {onTailor && (
            <OnboardingSecondaryButton disabled={pending} onClick={onTailor}>
              {t("Tailor my plan")}
            </OnboardingSecondaryButton>
          )}
          <OnboardingPrimaryButton busy={pending} onClick={startNow}>
            {first && first.stop.status !== "active"
              ? t({
                  description: "[start-button] Button that starts a learning activity.",
                  message: "Start",
                })
              : t("Continue")}
          </OnboardingPrimaryButton>
        </OnboardingActions>
      }
      className="gap-8"
      rail={
        hasPath && (
          <OnboardingRailSection id={pathTitleId} title={t("Your path")}>
            <RevealPathParts stages={stages} />
          </OnboardingRailSection>
        )
      }
    >
      <div className="flex flex-col gap-6">
        {(first || preparing) && (
          <div className="flex items-center ps-2 pt-2">
            {first ? <FirstSetLine {...first} /> : <PreparingLine />}
          </div>
        )}

        <OnboardingHeading>
          <OnboardingTitle className="text-balance">
            {preparing ? t("Choosing your first lessons") : t("Your plan is ready")}
          </OnboardingTitle>
          {/* On Learn and Full plan the goal's name is already in the page's switcher. */}
          {!embedded && <OnboardingDescription>{goalName}</OnboardingDescription>}
        </OnboardingHeading>
      </div>

      {first && <FirstSetRows {...first} onStart={startFromTile} />}
      {preparing && <FirstSetSkeleton />}

      {(hasPath || onHowItWorks) && (
        <ListGroup>
          {hasPath && (
            <div className="min-[72rem]:hidden">
              <RevealPathRow stages={stages} />
            </div>
          )}
          {onHowItWorks && <HowItWorksRow onOpen={onHowItWorks} />}
        </ListGroup>
      )}
    </OnboardingColumn>
  );
}
