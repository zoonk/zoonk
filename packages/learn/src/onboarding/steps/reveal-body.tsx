"use client";

import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { type PlanRevealDays } from "@zoonk/core/view-models/today/get-plan-reveal-today";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { StepOpenFailed } from "../../_components/step-open-failed";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { PlanAudienceLine, PlanChoiceLines } from "../../plan/plan-choice-lines";
import { usePlanScreen } from "../../plan/plan-context";
import { PlanEditor } from "../../plan/plan-editor";
import { type PlanEditorSection } from "../../plan/plan-editor-sections";
import { type DayStepOpen } from "../../session/day-step-opener";
import { type DayStep } from "../../session/session-types";
import { isFinished } from "../../today/today-queue";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { useOnboardingSection } from "../onboarding-host";
import { OnboardingRailSection } from "../onboarding-rail";
import { SavePlanNote } from "../save-plan-note";
import { UsualStructureNote } from "./notice-reading";
import { RevealFirstStep } from "./reveal-first-step";
import { RevealNoticeDay } from "./reveal-notice-day";
import { RevealReadouts } from "./reveal-readouts";
import { RevealDayOpener, findRevealStart } from "./reveal-start";
import { RevealStructure } from "./reveal-structure";

/** The action says where it leads: lesson 1, the day's next step, or Today when nothing opens yet. */
function useStartLabel({ started, step }: { started: boolean; step: DayStep | null }): string {
  const t = useExtracted();

  if (started) {
    return t("Continue");
  }

  if (!step) {
    return t("Go to Today");
  }

  return step.kind === "learn"
    ? t("Start lesson 1")
    : t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
}

function RevealActions({
  failure,
  isGuest,
  label,
  onStart,
  pending,
  signUpHref,
}: {
  /** What failed, so the learner reads whether the plan didn't save or its step didn't open. */
  failure: StartFailure | null;
  isGuest: boolean;
  label: string;
  onStart: () => void;
  pending: boolean;
  signUpHref: string;
}) {
  return (
    <OnboardingActions
      failed={failure === "saveFailed"}
      note={
        (failure === "openFailed" || isGuest) && (
          <>
            {failure === "openFailed" && <StepOpenFailed />}
            {isGuest && (
              <SavePlanNote className="text-left lg:text-right" signUpHref={signUpHref} />
            )}
          </>
        )
      }
    >
      <OnboardingPrimaryButton busy={pending} onClick={onStart}>
        {label}
      </OnboardingPrimaryButton>
    </OnboardingActions>
  );
}

type StartFailure = "openFailed" | "saveFailed";

/**
 * What the learner chose, to check before starting: the time a day and where the plan ends, an
 * exam's options, and the lines that only show when the plan needs something from them. Under the
 * title, and beside what the plan holds from 72rem.
 */
function RevealPlan({ onAdjust }: { onAdjust: (section: PlanEditorSection | null) => void }) {
  const { plan } = usePlanScreen();

  return (
    <div className="flex min-w-0 flex-col gap-5" data-slot="reveal-plan">
      <RevealReadouts onAdjust={() => onAdjust(null)} />
      <PlanChoiceLines choices={plan.examChoices} onChange={() => onAdjust("choices")} />
      <PlanAudienceLine onChange={() => onAdjust("audience")} />
      <RevealNoticeDay />
      {plan.notice === "usual" && <UsualStructureNote />}
    </div>
  );
}

type RevealBodyProps = {
  /** The learner's buddy, cheering; `null` is the default one, `undefined` not known yet. */
  buddy?: LearnBuddy | null;
  isGuest: boolean;
  onStart: () => Promise<boolean>;
  reveal: PlanRevealDays | null;
  signUpHref: string;
  syllabus: SyllabusView | null;
};

function RevealColumn({
  buddy,
  isGuest,
  onStart,
  openStep,
  reveal,
  signUpHref,
  syllabus,
}: RevealBodyProps & { openStep: DayStepOpen | null }) {
  const t = useExtracted();
  const { goal } = usePlanScreen();
  const embedded = useOnboardingSection();
  const started = reveal?.today.blocks.some((block) => isFinished(block)) ?? false;
  const startStep = findRevealStart(reveal);

  const startRequested = useRef(false);
  const [starting, startTransition] = useTransition();
  const [startFailure, setStartFailure] = useState<StartFailure | null>(null);

  // Busy until the next page opens; a failed start keeps the learner here.
  const start = () => {
    if (starting || startRequested.current) {
      return;
    }

    startRequested.current = true;
    setStartFailure(null);

    startTransition(async () => {
      const { data } = await safeAsync(
        openStep && startStep
          ? () => openStep(startStep)
          : async () => ((await onStart()) ? ("opened" as const) : ("saveFailed" as const)),
      );

      startRequested.current = false;
      setStartFailure(data === "opened" || data === "left" ? null : (data ?? "saveFailed"));
    });
  };

  const [editor, setEditor] = useState<{ open: boolean; section: PlanEditorSection | null }>({
    open: false,
    section: null,
  });

  const planTitleId = useId();
  const startLabel = useStartLabel({ started, step: startStep });
  const adjust = (section: PlanEditorSection | null) => setEditor({ open: true, section });

  return (
    <OnboardingColumn
      bar={
        <RevealActions
          failure={startFailure}
          isGuest={isGuest}
          label={startLabel}
          onStart={start}
          pending={starting}
          signUpHref={signUpHref}
        />
      }
      className="gap-8"
      rail={
        <OnboardingRailSection id={planTitleId} title={t("Your plan")}>
          <RevealPlan onAdjust={adjust} />
        </OnboardingRailSection>
      }
    >
      <OnboardingHeading>
        <div className="flex h-(--buddy-height) items-end [--buddy-height:--spacing(24)]">
          {buddy !== undefined && (
            <BuddyArt
              buddy={buddy}
              expression="happy"
              fit="ink"
              reaction={{ act: "cheer", delayMs: BEAT_MS }}
              studiedToday
              view="body"
            />
          )}
        </div>
        <OnboardingTitle className="text-balance">{t("Your plan is ready")}</OnboardingTitle>
        {/* On Today the goal's name is already the page's, in its switcher. */}
        {!embedded && <OnboardingDescription>{goal.displayName}</OnboardingDescription>}
      </OnboardingHeading>

      <div className="min-[72rem]:hidden">
        <RevealPlan onAdjust={adjust} />
      </div>

      <div className="flex flex-col gap-4">
        {startStep && (
          <RevealFirstStep first={!started} onStart={start} pending={starting} step={startStep} />
        )}

        <RevealStructure syllabus={syllabus} />
      </div>

      <PlanEditor
        onOpenChange={(open) => setEditor({ ...editor, open })}
        open={editor.open}
        section={editor.section}
      />
    </OnboardingColumn>
  );
}

/** Start opens the day's next step, and goes to Today only when none can open yet. */
export function RevealBody({
  goalId,
  markRevealed,
  refresh,
  ...props
}: RevealBodyProps & {
  goalId: string;
  markRevealed: () => Promise<boolean>;
  refresh: () => void;
}) {
  return (
    <RevealDayOpener
      goalId={goalId}
      markRevealed={markRevealed}
      refresh={refresh}
      reveal={props.reveal}
    >
      {(openStep) => <RevealColumn {...props} openStep={openStep} />}
    </RevealDayOpener>
  );
}
