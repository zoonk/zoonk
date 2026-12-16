"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { DraftScreen } from "./entry/draft-screen";
import { GoalStartEntry } from "./entry/goal-attachments";
import { GuestGoalGate } from "./entry/guest-goal-gate";
import { useStartMaterial, useSubmitGoal } from "./entry/material-goal";
import { forgetHandedOffGoal, getHandedOffGoal } from "./entry/understanding-start";
import { SendingGoal } from "./entry/understanding-wait";
import { type MaterialStorage } from "./entry/unsent-material";
import { useDraftActions } from "./entry/use-draft-actions";
import { useFollowSavedDraft } from "./entry/use-follow-saved-draft";
import { useGoalCreation } from "./entry/use-goal-creation";
import { useSubmitUnderstanding } from "./entry/use-submit-understanding";
import { type GoalError } from "./goal-errors";
import {
  type GoalLimit,
  type OnboardingActions,
  type OnboardingNavigation,
  type OnboardingRoutes,
} from "./onboarding-actions";
import { OnboardingFrame } from "./onboarding-frame";
import { OnboardingRailProvider } from "./onboarding-rail";
import {
  MaterialScreen,
  StartRail,
  useExamplesThroughBox,
  useExplanationStart,
} from "./start-screens";
import {
  type StartState,
  getBack,
  getInitialState,
  getScreenKey,
  showsRail,
  toDraftState,
} from "./start-state";
import { useFocusTitleOnNewScreen } from "./use-focus-title";

export function StartFlow({
  needsAccount = false,
  ...props
}: React.ComponentProps<typeof GoalStartFlow> & { needsAccount?: boolean }) {
  if (needsAccount) {
    return (
      <OnboardingFrame>
        <GuestGoalGate routes={props.routes} />
      </OnboardingFrame>
    );
  }

  return <GoalStartFlow {...props} />;
}

/**
 * A goal sent from another page goes on here; a replayed mount, or the page shown again after the
 * learner went elsewhere, follows the same send again until its outcome is taken.
 */
function useFollowSubmission({
  draft,
  submission: { follow, settle },
  takes,
}: {
  draft: OnboardingDraftView | null;
  submission: ReturnType<typeof useSubmitUnderstanding>;
  takes: boolean;
}) {
  const settleShown = useEffectEvent((shown: OnboardingDraftView) => settle(shown));

  useEffect(() => {
    if (draft) {
      settleShown(draft);
    }
  }, [draft]);

  const followHandedOff = useEffectEvent(async (signal: AbortSignal) => {
    const handedOff = getHandedOffGoal();

    if (!handedOff) {
      return;
    }

    await follow({ ...handedOff, signal });

    if (!signal.aborted) {
      forgetHandedOffGoal(handedOff);
    }
  });

  useEffect(() => {
    if (!takes) {
      return;
    }

    const controller = new AbortController();
    void followHandedOff(controller.signal);
    return () => controller.abort();
  }, [takes]);

  return () => {
    const handoff = takes ? getHandedOffGoal() : null;

    if (handoff) {
      forgetHandedOffGoal(handoff);
    }
  };
}

function openSetup(navigation: OnboardingNavigation, draft: OnboardingDraftView) {
  return (id: string, goalIds?: string[]) =>
    navigation.toSteps(
      id,
      goalIds && draft.understanding?.status === "goals" ? { draft, goalIds } : undefined,
    );
}

type GoalStartFlowProps = {
  actions: OnboardingActions;
  /** `null` is the resolved default buddy; `undefined` isn't known yet. */
  buddy?: LearnBuddy | null;
  canAttach?: boolean;
  confirmed?: boolean;
  defaultGoal?: string;
  entryNotice?: React.ReactNode;
  fromSharedPlan?: boolean;
  goalLimit?: GoalLimit | null;
  initialDraft?: OnboardingDraftView | null;
  navigation: OnboardingNavigation;
  routes: OnboardingRoutes;
  /** `/start` itself, which shows the goal another page sent; never a flow embedded in another page. */
  takesHandedOffGoal?: boolean;
  unsent?: MaterialStorage;
};

function useStartDraft({
  confirmed,
  creation,
  initialDraft,
  navigation,
  setState,
  state,
}: {
  confirmed?: boolean;
  creation: ReturnType<typeof useGoalCreation>;
  initialDraft: OnboardingDraftView | null;
  navigation: OnboardingNavigation;
  setState: React.Dispatch<React.SetStateAction<StartState>>;
  state: StartState;
}) {
  const takeDraft = (draft: OnboardingDraftView) => {
    creation.clearActiveGoalsError(draft);
    setState((current) => toDraftState({ current, draft }));
  };

  const shown = state.kind === "draft" ? state.draft : null;
  const savedDraft = useFollowSavedDraft({ follow: takeDraft, initialDraft, shown });

  const showDraft = (draft: OnboardingDraftView) => {
    navigation.showDraft(draft.id);
    savedDraft.markOwn();
    takeDraft(draft);
  };

  const restoreCard =
    confirmed && state.kind === "draft"
      ? ({ error }: { error: GoalError }) => {
          creation.setError(error);
          setState(state);
        }
      : undefined;

  return { draft: shown, restoreCard, showDraft };
}

function GoalStartFlow({
  actions,
  buddy,
  canAttach = false,
  confirmed,
  defaultGoal = "",
  entryNotice,
  fromSharedPlan = false,
  goalLimit = null,
  initialDraft = null,
  navigation,
  routes,
  takesHandedOffGoal = false,
  unsent,
}: GoalStartFlowProps) {
  const creation = useGoalCreation();

  const [state, setState] = useState<StartState>(() =>
    getInitialState({ defaultGoal, initialDraft, takesHandedOffGoal }),
  );

  const material = useStartMaterial({
    restore: state.kind === "entry",
    unsent: state.kind === "sending" ? undefined : unsent,
  });

  useFocusTitleOnNewScreen(getScreenKey(state));

  const card = useStartDraft({ confirmed, creation, initialDraft, navigation, setState, state });

  const draftActions = useDraftActions({
    draft: card.draft,
    onDraft: card.showDraft,
    understanding: actions.understanding,
  });

  const showEntry = ({ error = null, words }: { error?: GoalError | null; words: string }) => {
    draftActions.cancel();
    submission.cancel();
    cancelHandoff();
    navigation.showDraft(null);
    creation.clearError();
    setState({ error, kind: "entry", words });
  };

  const { answerOrExplain, startExplanation } = useExplanationStart({
    actions,
    creation,
    material,
    navigation,
    toQuestions: (firstQuestion) => setState({ firstQuestion, kind: "questions" }),
  });

  const submission = useSubmitUnderstanding({
    draftId: state.kind === "draft" ? state.draft.id : null,
    onDraft: (draft) => {
      material.clear();
      card.showDraft(draft);
    },
    onError: card.restoreCard ?? showEntry,
    onExplanation: answerOrExplain,
    onMaterialUnavailable: ({ sourceIds, words }) => {
      material.markMissing(sourceIds);
      showEntry({ words });
    },
    onSending: ({ attemptId, goal, sentAt, words }) => {
      draftActions.cancel();
      setState({ attemptId, goal, kind: "sending", sentAt, words });
    },
    understanding: actions.understanding,
  });

  const cancelHandoff = useFollowSubmission({
    draft: card.draft,
    submission,
    takes: takesHandedOffGoal && initialDraft === null && state.kind === "sending",
  });

  const goalSend = useSubmitGoal({
    material,
    onAsk: (firstQuestion) => {
      material.clear();
      setState({ firstQuestion, kind: "questions" });
    },
    onChoose: () => setState({ kind: "choose" }),
    understand: (sent) => void submission.send(sent),
  });

  /** The draft holds the material it was sent with, so editing brings it back after a reload too. */
  const editDraft = (draft: OnboardingDraftView) => {
    material.restore(draft);
    showEntry({ words: draft.prompt });
  };

  const atGoalLimit = goalLimit?.reason === "activeGoals";
  const onBack = getBack({ editDraft, question: material.question, showEntry, state });
  const bar = { backDisabled: creation.isCreating, onBack };

  const t = useExtracted();
  const examples = useExamplesThroughBox(goalSend.submit);

  const rail = showsRail({ atGoalLimit, hasMaterial: material.attached.length > 0, state }) ? (
    <StartRail examples={state.kind === "entry" ? examples : undefined} hasAccount={canAttach} />
  ) : null;

  return (
    <OnboardingRailProvider rail={rail}>
      <OnboardingFrame
        bar={{ ...bar, backLabel: t("What’s your goal?") }}
        notice={state.kind === "entry" && entryNotice}
      >
        {state.kind === "entry" && (
          <GoalStartEntry
            atGoalLimit={atGoalLimit}
            attach={actions.attach}
            canAttach={canAttach}
            defaultGoal={state.words}
            error={state.error}
            fromSharedPlan={fromSharedPlan}
            material={material}
            {...examples.box}
            onSubmit={goalSend.submit}
            routes={routes}
          />
        )}

        <MaterialScreen
          ask={actions.askMaterial}
          buddy={buddy}
          items={material.attached}
          question={material.question}
          onChoose={(intent) => goalSend.submit({ attached: material.attached, intent, typed: "" })}
          state={state}
        />

        {state.kind === "sending" && (
          <SendingGoal attemptId={state.attemptId} goal={state.goal} since={state.sentAt} />
        )}

        {state.kind === "draft" && (
          <DraftScreen
            actions={actions}
            creation={{
              error: creation.error,
              isCreating: creation.isCreating || submission.isSubmitting,
              run: (run) =>
                creation.create({
                  onCreated: openSetup(navigation, state.draft),
                  onLimit: () => void draftActions.loadRead(),
                  run,
                }),
              startExplanation,
            }}
            draft={state.draft}
            draftActions={draftActions}
            goalLimit={goalLimit}
            hasAccount={canAttach}
            onBack={() => editDraft(state.draft)}
            onReplace={(sources) => goalSend.replace(state.draft, sources)}
            onRewrite={(goal) => goalSend.rewrite({ draft: state.draft, goal })}
            routes={routes}
            sentAt={state.sentAt}
          />
        )}
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}
