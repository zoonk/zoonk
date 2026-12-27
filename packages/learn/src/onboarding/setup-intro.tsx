"use client";

import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { type GenerationFirstLesson } from "../generation/generation-run";
import { usePlayMissionDone } from "../missions/mission-done-context";
import { type FlowState } from "./_utils/answered-step";
import { GoalOverview, type GoalOverviewPress } from "./goal-overview";
import { type OnboardingActions, type OnboardingNavigation } from "./onboarding-actions";
import { AboutYouIntro } from "./steps/about-you-intro";

/** A question the plan can be built without: asked only once the learner chose to personalize. */
function isOptionalStep({ current, view }: FlowState): boolean {
  return current !== "plan" && current !== "buddy" && !view.required.includes(current);
}

/**
 * Personalize waits for the learner's choice: a goal made before its overview (an exam with a
 * required question) shows it after that question, before the first optional one.
 */
function showsOverview({ overview, state }: { overview: boolean; state: FlowState }): boolean {
  const personalize = state.view.guide.steps.find((step) => step.key === "personalize");
  return overview && personalize?.state === "current" && isOptionalStep(state);
}

/**
 * What a goal's setup shows before a question: the overview, until the learner chooses how to start,
 * and About you's intro before its first question. Null when a question shows.
 */
export function useSetupIntro({
  actions,
  firstLesson,
  navigation,
  onLater,
  overview,
  pending,
  shown,
  state,
}: {
  actions: OnboardingActions;
  firstLesson: GenerationFirstLesson | null;
  navigation: OnboardingNavigation;
  onLater: () => void;
  /** Opened right after the goal was made, its overview still to show. */
  overview: boolean;
  pending: boolean;
  shown: FlowState;
  state: FlowState;
}): React.ReactNode {
  const t = useExtracted();
  const [overviewPress, setOverviewPress] = useState<GoalOverviewPress | null>(null);
  const [startFailed, setStartFailed] = useState(false);
  const [aboutYouOpened, setAboutYouOpened] = useState(false);

  /**
   * Personalize asks every question left; lesson 1 first saves the choice, so the build waits for
   * none of the plan's questions, and opens lesson 1 when it's ready.
   */
  const chooseStart = async (press: GoalOverviewPress) => {
    const goalId = state.view.goal.id;

    if (press === "personalize") {
      navigation.toTailor(goalId);
      return;
    }

    const outcome = await actions.answer({
      goalId,
      input: { question: "questionsLater" },
      tailor: false,
    });

    const lesson = firstLesson?.status === "ready" ? firstLesson : null;

    if (outcome.status !== "saved") {
      setOverviewPress(null);
      setStartFailed(true);
      return;
    }

    navigation.toGoal(goalId, lesson ? { kind: "lesson", lessonId: lesson.id } : { kind: "setup" });
  };

  if (showsOverview({ overview, state })) {
    return (
      <GoalOverview
        guide={state.view.guide}
        instrument={state.view.instrument}
        kind={state.view.goal.kind}
        onPress={(press) => {
          setOverviewPress(press);
          setStartFailed(false);
          void chooseStart(press);
        }}
        pressed={overviewPress}
        title={state.view.goal.displayName}
      >
        {startFailed && (
          <ChangeSaveError>{t("That didn’t go through. Try again in a moment.")}</ChangeSaveError>
        )}
      </GoalOverview>
    );
  }

  // A learner who answered or skipped one already knows what About you is.
  const aboutYouBegun = state.view.profile.questions.some((question) => question.status !== null);

  if (isProfileQuestion(state.current) && !aboutYouOpened && !aboutYouBegun) {
    return (
      <AboutYouIntro
        count={state.view.guide.aboutYouQuestions}
        onAnswerNow={() => setAboutYouOpened(true)}
        onLater={onLater}
        pending={pending}
        questions={shown.view.steps.filter((step) => isProfileQuestion(step))}
      />
    );
  }

  return null;
}

/** The answers as the flow sends them: one that finished a mission plays its moment. */
export function useAnswersWithMoments(actions: OnboardingActions): OnboardingActions {
  const playMissionDone = usePlayMissionDone();

  return {
    ...actions,
    answer: async (input) => {
      const outcome = await actions.answer(input);

      if (outcome.status === "saved") {
        playMissionDone(outcome.onboardingMissions, () => null);
      }

      return outcome;
    },
  };
}
