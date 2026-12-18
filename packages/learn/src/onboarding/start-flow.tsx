"use client";

import {
  type OnboardingDraftView,
  type OnboardingFirstLesson,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useState } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { OnboardingBuddyProvider } from "./buddy-says";
import { useBuddyKept } from "./entry/buddy-kept";
import { DraftScreen } from "./entry/draft-screen";
import { type GoalStart } from "./entry/draft-start";
import { GoalStartEntry } from "./entry/goal-attachments";
import { GuestGoalGate } from "./entry/guest-goal-gate";
import { useStartMaterial, useSubmitGoal } from "./entry/material-goal";
import { SendingGoal } from "./entry/understanding-wait";
import { type MaterialStorage } from "./entry/unsent-material";
import { useDraftActions } from "./entry/use-draft-actions";
import { useFollowSubmission } from "./entry/use-follow-submission";
import { useGoalCreation } from "./entry/use-goal-creation";
import { useSubmitUnderstanding } from "./entry/use-submit-understanding";
import { type GoalError } from "./goal-errors";
import {
  type GoalLimit,
  type GoalOpens,
  type OnboardingActions,
  type OnboardingNavigation,
  type OnboardingRoutes,
} from "./onboarding-actions";
import { OnboardingFrame } from "./onboarding-frame";
import { useStartBar } from "./start-bar";
import { MaterialScreen, useExplanationStart, useStartScreens } from "./start-screens";
import { type StartState, getBack, getInitialState } from "./start-state";
import { useStartDraft } from "./use-start-draft";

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

function toOpens({
  firstLesson,
  start,
}: {
  firstLesson?: OnboardingFirstLesson | null;
  start?: GoalStart;
}): GoalOpens {
  if (start === "personalize") {
    return { kind: "tailor" };
  }

  if (start === "overview") {
    return { kind: "overview" };
  }

  return start === "lesson" && firstLesson?.status === "ready"
    ? { kind: "lesson", lessonId: firstLesson.id }
    : { kind: "setup" };
}

function openGoal({
  draft,
  navigation,
  start,
}: {
  draft: OnboardingDraftView;
  navigation: OnboardingNavigation;
  start?: GoalStart;
}) {
  return ({
    firstLesson,
    goalId,
    goalIds,
  }: {
    firstLesson?: OnboardingFirstLesson | null;
    goalId: string;
    goalIds?: string[];
  }) =>
    navigation.toGoal(
      goalId,
      toOpens({ firstLesson, start }),
      goalIds && draft.understanding?.status === "goals" ? { draft, goalIds } : undefined,
    );
}

/** The buddy is picked once per draft, before its first goal's overview. */
function useDraftBuddy(state: StartState) {
  const draft = state.kind === "draft" ? state.draft : null;
  const buddyPick = useBuddyKept(draft?.id ?? null);

  const choosingBuddy =
    draft?.status === "understood" && Boolean(draft.guide?.firstGoal) && !buddyPick.kept;

  return { buddyPick, choosingBuddy };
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

  const moveAfterSend = useStartScreens(state);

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
    toQuestions: (firstQuestion) =>
      moveAfterSend(() => setState({ firstQuestion, kind: "questions" })),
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
    onAsk: (firstQuestion) =>
      moveAfterSend(() => {
        material.clear();
        setState({ firstQuestion, kind: "questions" });
      }),
    onChoose: () => moveAfterSend(() => setState({ kind: "choose" })),
    understand: (sent) => void submission.send(sent),
  });

  /** The draft holds the material it was sent with, so editing brings it back after a reload too. */
  const editDraft = (draft: OnboardingDraftView) => {
    material.restore(draft);
    showEntry({ words: draft.prompt });
  };

  const { buddyPick, choosingBuddy } = useDraftBuddy(state);

  const { bar, closeCard, editing } = useStartBar({
    choosingBuddy,
    isCreating: creation.isCreating,
    onBack: getBack({ editDraft, question: material.question, showEntry, state }),
    setState,
    state,
  });

  return (
    <OnboardingBuddyProvider buddy={buddy ?? null}>
      <OnboardingFrame bar={bar} notice={state.kind === "entry" && entryNotice}>
        {state.kind === "entry" && (
          <GoalStartEntry
            atGoalLimit={goalLimit?.reason === "activeGoals"}
            attach={actions.attach}
            canAttach={canAttach}
            defaultGoal={state.words}
            error={state.error}
            fromSharedPlan={fromSharedPlan}
            material={material}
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
              run: (run, start) =>
                creation.create({
                  onCreated: openGoal({ draft: state.draft, navigation, start }),
                  onLimit: () => void draftActions.loadRead(),
                  run,
                }),
              startExplanation,
            }}
            buddy={buddyPick}
            draft={state.draft}
            draftActions={draftActions}
            editing={editing}
            goalLimit={goalLimit}
            hasAccount={canAttach}
            onBack={() => editDraft(state.draft)}
            onCloseCard={closeCard}
            onReplace={(sources) => goalSend.replace(state.draft, sources)}
            onRewrite={(goal) => goalSend.rewrite({ draft: state.draft, goal })}
            routes={routes}
            sentAt={state.sentAt}
          />
        )}
      </OnboardingFrame>
    </OnboardingBuddyProvider>
  );
}
