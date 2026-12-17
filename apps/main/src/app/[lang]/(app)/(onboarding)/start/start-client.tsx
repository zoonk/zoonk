"use client";

import { TryLessons } from "@/components/learn/try-lessons";
import { sendFromBrowser } from "@/lib/api/browser-api";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { useResetWhenDone } from "@/lib/use-reset-when-done";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { type Allowance } from "@zoonk/core/entitlements/contract";
import {
  type OnboardingDraftView,
  type StartMaterial,
  type StartMaterialInput,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type GoalLimit } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded } from "@zoonk/learn/onboarding/onboarding-frame";
import { StartFlow } from "@zoonk/learn/onboarding/start-flow";
import { getString } from "@zoonk/utils/json";
import { useMenuStartsGoal } from "../../(learn)/_components/switcher-goals";
import { useStartActions, useWebOnboardingRoutes } from "./onboarding-client-actions";
import { useOnboardingNavigation } from "./use-onboarding-navigation";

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

export function StartClient({
  allowance,
  canAttach,
  confirmation = null,
  defaultGoal,
  embedded = false,
  entryNotice,
  goalLimit,
  header,
  initialDraft,
  keepsTitle = false,
  needsAccount,
  planId,
  sampleLessons,
  unsent,
}: {
  allowance: Allowance | null;
  canAttach: boolean;
  confirmation?: { draft: OnboardingDraftView; goalIds: string[] } | null;
  defaultGoal: string;
  embedded?: boolean;
  entryNotice?: React.ReactNode;
  goalLimit: GoalLimit | null;
  header?: React.ReactNode;
  initialDraft: OnboardingDraftView | null;
  /** `header` has sections of its own, so the box's title keeps it apart from them. */
  keepsTitle?: boolean;
  needsAccount: boolean;
  planId: string | null;
  sampleLessons: SampleLesson[];
  unsent?: (StartMaterial & { owner: string }) | null;
}) {
  const reset = useResetWhenDone();
  // The goal made here used the words and draft this page opened with.
  const opensEmpty = reset.key > 0;
  const { toExplanation, toGoal, ...navigation } = useOnboardingNavigation();

  const { actions, confirmed, setConfirmed } = useStartActions({
    confirmation,
    planId,
    visit: reset.key,
  });

  const leaveForGoal = () => {
    reset.done();
    navigation.showDraft(null);
  };

  const routes = useWebOnboardingRoutes();
  // An unknown summary leaves answers without a buddy identity until the actual one arrives.
  const learner = useLearnerSummary();
  const buddy = learner.status === "ready" ? learner.summary.buddy : undefined;
  const menuStartsGoal = useMenuStartsGoal();

  const flow = (
    <TryLessons lessons={sampleLessons} origin={embedded ? "/today" : "/start"}>
      <AllowanceProvider allowance={allowance} refresh={navigation.refreshPages}>
        <GenerationFollowerProvider follower={WorkflowRunFollower}>
          <StartFlow
            key={reset.key}
            actions={actions}
            buddy={buddy}
            canAttach={canAttach}
            confirmed={Boolean(confirmed)}
            defaultGoal={opensEmpty ? "" : defaultGoal}
            entryNotice={entryNotice}
            fromSharedPlan={planId !== null}
            goalLimit={confirmed ? null : goalLimit}
            initialDraft={confirmed?.draft ?? (opensEmpty ? null : initialDraft)}
            navigation={{
              ...navigation,
              toExplanation: (goalId) => {
                leaveForGoal();
                toExplanation(goalId);
              },
              toGoal: (goalId, opens, card) => {
                if (card) {
                  // A reloaded draft has its own page key. Only the shared entry needs clearing for New goal.
                  if (!initialDraft) {
                    reset.done();
                  }

                  setConfirmed(card);
                } else {
                  leaveForGoal();
                }

                toGoal(goalId, opens, card);
              },
            }}
            needsAccount={needsAccount && !confirmed}
            routes={routes}
            takesHandedOffGoal={!embedded}
            unsent={!opensEmpty && unsent ? { ...unsent, save: saveMaterial } : undefined}
          />
        </GenerationFollowerProvider>
      </AllowanceProvider>
    </TryLessons>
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
