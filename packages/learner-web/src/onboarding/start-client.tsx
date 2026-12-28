"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type Allowance } from "@zoonk/core/entitlements/contract";
import {
  type OnboardingDraftView,
  type StartMaterial,
  type StartMaterialInput,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { JobStepProvider } from "@zoonk/learn/onboarding/entry/job-step";
import { type GoalLimit } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded } from "@zoonk/learn/onboarding/onboarding-frame";
import { StartFlow } from "@zoonk/learn/onboarding/start-flow";
import { HeldGoalsProvider } from "@zoonk/learn/shell/goal-slots";
import { getString } from "@zoonk/utils/json";
import { useRef } from "react";
import { JobUnderstood } from "../company/job-understood";
import { ReadyLessons } from "../components/learn/ready-lessons";
import { useMenuStartsGoal } from "../frame/switcher-goals";
import { sendFromBrowser } from "../lib/api/browser-api";
import { readHeldGoals } from "../lib/goals/held-goals";
import { noteSettledAppWrite } from "../lib/http/app-write-ledger";
import { type LearnerBuddy } from "../lib/learn/learner-buddy";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { useResetWhenDone } from "../lib/use-reset-when-done";
import { WorkflowRunFollower } from "../lib/workflow/workflow-run-follower";
import { useStartActions, useWebOnboardingRoutes } from "./onboarding-client-actions";
import { useOnboardingNavigation } from "./use-onboarding-navigation";

const drawJob: React.ComponentProps<typeof JobStepProvider>["value"] = (step) => (
  <JobUnderstood {...step} />
);

/**
 * The goal menu's own "New goal" shows in a phone's bar and in the open sidebar; the page says
 * it only where the menu doesn't, with the sidebar collapsed.
 */
const BESIDE_START_MENU_CLASS = "hidden in-data-[sidebar-collapsed]:lg:block";

async function saveMaterial(body: StartMaterialInput) {
  const response = await sendFromBrowser({
    body,
    keepalive: true,
    method: "PUT",
    path: "/v1/onboarding/material",
  });

  return response?.ok ? getString(await response.json(), "revision") : null;
}

/** The flow's allowance, and the goals that fill the learner's slots for its gate at the limit. */
function StartProviders({
  allowance,
  children,
  coveredBy,
  learner,
  refresh,
}: React.ComponentProps<typeof AllowanceProvider> & { learner: LearnerSummaryState }) {
  return (
    <JobStepProvider value={drawJob}>
      <AllowanceProvider allowance={allowance} coveredBy={coveredBy} refresh={refresh}>
        <HeldGoalsProvider value={readHeldGoals(learner)}>{children}</HeldGoalsProvider>
      </AllowanceProvider>
    </JobStepProvider>
  );
}

export function StartClient({
  allowance,
  canAttach,
  confirmation = null,
  coveredBy,
  defaultGoal,
  embedded = false,
  entryNotice,
  goalLimit,
  header,
  initialDraft,
  keepsTitle = false,
  learnerBuddy,
  needsAccount,
  planId,
  readyLessons,
  unsent,
}: {
  allowance: Allowance | null;
  canAttach: boolean;
  confirmation?: { draft: OnboardingDraftView; goalIds: string[] } | null;
  coveredBy?: string | null;
  defaultGoal: string;
  embedded?: boolean;
  entryNotice?: React.ReactNode;
  goalLimit: GoalLimit | null;
  header?: React.ReactNode;
  initialDraft: OnboardingDraftView | null;
  /** `header` has sections of its own, so the box's title keeps it apart from them. */
  keepsTitle?: boolean;
  /** Read with the page, so its first render already draws the learner's own buddy. */
  learnerBuddy: LearnerBuddy | null;
  needsAccount: boolean;
  planId: string | null;
  readyLessons: ReadyLessonsPage;
  unsent?: (StartMaterial & { owner: string }) | null;
}) {
  const reset = useResetWhenDone();
  // The goal made here used the words and draft this page opened with.
  const opensEmpty = reset.key > 0;
  const page = useRef<HTMLDivElement>(null);
  const { actions, confirmed } = useStartActions({ confirmation, planId });
  const { toExplanation, toGoal, ...navigation } = useOnboardingNavigation({ confirmed, page });
  const movedOn = useRef(false);

  /**
   * Once the address names another draft than the page opened with, reading the page again would
   * start the flow over and drop what's in its box: the pages kept from before are read on the way
   * out instead, and this one counts what it spent.
   */
  const refreshPages = () => {
    if (movedOn.current) {
      noteSettledAppWrite();
    } else {
      navigation.refreshPages();
    }
  };

  const showDraft = (draftId: string | null) => {
    movedOn.current = draftId !== (initialDraft?.id ?? null);
    navigation.showDraft(draftId);
  };

  const leaveForGoal = () => {
    reset.done();
    showDraft(null);
  };

  const routes = useWebOnboardingRoutes();
  const learner = useLearnerSummary();
  const buddy = learner.status === "ready" ? learner.summary.buddy : (learnerBuddy ?? undefined);
  const menuStartsGoal = useMenuStartsGoal();

  const flow = (
    <ReadyLessons firstPage={readyLessons} origin={embedded ? "/today" : "/start"}>
      <StartProviders
        allowance={allowance}
        coveredBy={coveredBy}
        learner={learner}
        refresh={refreshPages}
      >
        <GenerationFollowerProvider follower={WorkflowRunFollower}>
          <div className="contents" ref={page}>
            <StartFlow
              key={reset.key}
              actions={actions}
              buddy={buddy}
              buddyPicked={learnerBuddy?.picked ?? false}
              canAttach={canAttach}
              confirmed={Boolean(confirmed)}
              defaultGoal={opensEmpty ? "" : defaultGoal}
              entryNotice={entryNotice}
              fromSharedPlan={planId !== null}
              goalLimit={confirmed ? null : goalLimit}
              initialDraft={confirmed?.draft ?? (opensEmpty ? null : initialDraft)}
              navigation={{
                ...navigation,
                showDraft,
                toExplanation: (goalId) => {
                  leaveForGoal();
                  toExplanation(goalId);
                },
                toGoal: (goalId, opens, card) => {
                  leaveForGoal();
                  toGoal(goalId, opens, card);
                },
              }}
              needsAccount={needsAccount && !confirmed}
              routes={routes}
              takesHandedOffGoal={!embedded}
              unsent={!opensEmpty && unsent ? { ...unsent, save: saveMaterial } : undefined}
            />
          </div>
        </GenerationFollowerProvider>
      </StartProviders>
    </ReadyLessons>
  );

  return embedded ? (
    <OnboardingEmbedded
      header={header}
      titleClassName={menuStartsGoal && !keepsTitle ? BESIDE_START_MENU_CLASS : undefined}
    >
      {flow}
    </OnboardingEmbedded>
  ) : (
    flow
  );
}
