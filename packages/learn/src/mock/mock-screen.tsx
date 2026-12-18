"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { TimerOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PendingMeter, PendingReadout } from "../_components/pending-readout";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { TaskActions } from "../_components/task-layout";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { TaskMainButton } from "../shell/task-frame";
import { MockBreak } from "./mock-break";
import { useRefreshPastMockDeadline } from "./mock-clock";
import { type MockActions, type MockHrefs, MockProvider, useMockScreen } from "./mock-context";
import { MockExpired } from "./mock-expired";
import { MockEyebrow, MockFrame } from "./mock-frame";
import { useMockTitle } from "./mock-labels";
import { MockResultView } from "./mock-result-view";
import { MockRunnerView } from "./mock-runner-view";
import { MockSpeakingView } from "./mock-speaking";
import { usePreloadWrittenResult } from "./mock-written-result";
import { useMockRunner } from "./use-mock-runner";

export type {
  MockActions,
  MockEssayGrading,
  MockHandIn,
  MockPlanOfferOutcome,
  MockPlayOutcome,
} from "./mock-context";

/** Every section is done, but the hand-in didn't go through. */
function MockHandInAgain() {
  const t = useExtracted();
  const { runner } = useMockScreen();

  return (
    <MockFrame
      footer={
        <TaskActions>
          <TaskMainButton
            busy={runner.busy === "finish"}
            disabled={runner.pending}
            onClick={() => void runner.finish()}
          >
            {t("See result")}
          </TaskMainButton>
        </TaskActions>
      }
    >
      <StepCard>
        <StepHeader>
          <StepTitle>{t("Mock exam handed in")}</StepTitle>
          <StepDetail>{t("Your answers are saved.")}</StepDetail>
        </StepHeader>
      </StepCard>
    </MockFrame>
  );
}

/** The report while a typed answer is still graded: its score's place held, so it lands there. */
function MockScorePending() {
  const t = useExtracted();
  const title = useMockTitle();
  const { runner } = useMockScreen();

  return (
    <MockFrame
      footer={
        <TaskActions>
          <TaskMainButton disabled onClick={() => void runner.finish()}>
            {t("Continue")}
          </TaskMainButton>
        </TaskActions>
      }
      headerTitle={title(runner.view)}
    >
      <StepCard>
        <StepHeader aria-busy="true" className="w-full gap-3">
          <StepTitle className="w-full">
            <PendingReadout>{t("Checking your answers")}</PendingReadout>
          </StepTitle>
          <PendingMeter />
        </StepHeader>
      </StepCard>
    </MockFrame>
  );
}

/** A clock never starts grading: time closes the answers, and the learner hands them in. */
function MockTimeUp() {
  const t = useExtracted();
  const { actions, runner } = useMockScreen();
  const isLast = runner.view.current?.section === runner.view.sections.length - 1;
  const handingIn = runner.busy === "submit";
  const action = isLast ? t("See result") : t("Continue");
  useRefreshPastMockDeadline({ deadline: runner.view.current?.deadline, refresh: actions.refresh });

  return (
    <MockFrame
      footer={
        <TaskActions>
          <TaskMainButton
            busy={handingIn}
            disabled={runner.pending}
            onClick={() => void runner.submitSection()}
          >
            {action}
          </TaskMainButton>
        </TaskActions>
      }
    >
      <StepCard>
        <TimerOffIcon aria-hidden="true" className="text-muted-foreground size-6" />

        <StepHeader>
          <MockEyebrow />
          <StepTitle>{t("Time’s up")}</StepTitle>
          {runner.saveStatus === "saved" && <StepDetail>{t("Your answers are saved.")}</StepDetail>}
        </StepHeader>
      </StepCard>
    </MockFrame>
  );
}

function MockStage() {
  const { runner } = useMockScreen();
  const { view } = runner;

  if (view.status === "expired") {
    return <MockExpired />;
  }

  if (view.status === "finished") {
    return <MockResultView />;
  }

  // Handed in with a typed answer still being graded: its score follows on its own.
  if (view.status === "handedIn") {
    return <MockScorePending />;
  }

  if (view.breakUntil && !view.current) {
    return <MockBreak until={view.breakUntil} />;
  }

  if (view.current && runner.timeUp) {
    return <MockTimeUp />;
  }

  if (view.current?.kind === "speaking") {
    return <MockSpeakingView />;
  }

  return view.current ? <MockRunnerView /> : <MockHandInAgain />;
}

export function MockScreen({
  actions,
  ask,
  buddy,
  hrefs,
  mock,
}: {
  actions: MockActions;
  ask?: React.ReactNode;
  buddy?: LearnBuddy | null;
  hrefs: MockHrefs;
  mock: MockView;
}) {
  const runner = useMockRunner({ actions, initial: mock });
  usePreloadWrittenResult(runner.view.sections);
  // A result still settling when opened plays what it earned once it settles.
  const openedFinished = useFirstValue(mock.status === "finished" && !mock.settling);

  return (
    <MockProvider value={{ actions, ask, buddy, hrefs, runner }}>
      <CelebrationScope play={!openedFinished}>
        <MockStage />
      </CelebrationScope>
    </MockProvider>
  );
}
