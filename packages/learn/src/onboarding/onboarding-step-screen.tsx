"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentProps, Suspense, useEffect } from "react";
import { useAppLocale } from "../_utils/locale";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { ClaimedDeckProvider, usePreloadedDeck } from "../wait/wait-deck";
import { getExamTarget, readKnownSubjects } from "./_utils/onboarding-view-reads";
import { getGoalSubject } from "./goal-subject";
import {
  type OnboardingActions,
  type OnboardingAnswer,
  type OnboardingRoutes,
  type OpenStop,
  type RevealedPlan,
} from "./onboarding-actions";
import { OnboardingScreenTop } from "./onboarding-frame";
import { BuddyStep } from "./steps/buddy-step";
import { CountryStep } from "./steps/country-step";
import { DateStep } from "./steps/date-step";
import { ExamChoiceStep } from "./steps/exam-choice-step";
import { readLevelChoice } from "./steps/level-choices";
import { PlacementStepScreen } from "./steps/placement-step-screen";
import { PlanReveal } from "./steps/plan-reveal";
import { type ProfileStepScreen } from "./steps/profile-step";
import { type ProfileStepState } from "./steps/profile-step-state";
import { FollowUpsStep, LevelStep, PurposeStep, TextStep } from "./steps/question-steps";
import { ReasonStep } from "./steps/reason-step";
import { RoleStep } from "./steps/role-step";
import { SubjectsLevelStep } from "./steps/subjects-level-step";
import { getFirstLesson } from "./steps/wait-run";

/** Profile questions check answers as they're typed; the check loads once setup is on screen. */
const profileStep = createOnDemand(() => import("./steps/profile-step"));

function LoadedProfileStep(props: ComponentProps<typeof ProfileStepScreen>) {
  const Screen = profileStep.useRequiredModule().ProfileStepScreen;
  return <Screen {...props} />;
}

const QUESTION_STEPS = [
  "contentCountry",
  "purpose",
  "role",
  "reason",
  "target",
  "targetDate",
  "followUps",
  "examChoice",
  "level",
] as const;

type QuestionStep = (typeof QUESTION_STEPS)[number];

function isQuestionStep(step: PathOnboardingStep): step is QuestionStep {
  return QUESTION_STEPS.some((question) => question === step);
}

function QuestionStepScreen({
  onAnswer,
  pending,
  step,
  subject,
  view,
}: {
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
  step: QuestionStep;
  subject: string;
  view: PathOnboardingView;
}) {
  const props = { onAnswer, pending };

  switch (step) {
    case "contentCountry":
      return (
        <CountryStep
          {...props}
          {...view.contentCountry}
          exam={view.goal.kind === "exam"}
          language={view.goal.language}
          subject={subject}
        />
      );
    case "purpose":
      return <PurposeStep {...props} subject={subject} />;
    case "role":
      return (
        <RoleStep
          {...props}
          purpose={view.goal.details.purpose === "careerChange" ? "careerChange" : "work"}
        />
      );
    case "reason":
      return (
        <ReasonStep
          {...props}
          reasons={view.languageAim?.reasons ?? []}
          subject={subject}
          targetLanguage={view.goal.targetLanguage}
          targetRegion={view.goal.targetRegion}
        />
      );
    case "target":
      return (
        <TextStep
          {...props}
          key={step}
          question={getExamTarget(view.goal.details)}
          subject={subject}
        />
      );
    case "targetDate":
      return (
        <DateStep
          {...props}
          booked={view.bookedExam}
          dateProblem={view.dateProblem}
          exam={view.examDays}
          initialDate={view.goal.examDate}
          timeZone={view.goal.timezone}
          subject={subject}
        />
      );
    case "followUps":
      return <FollowUpsStep {...props} questions={view.followUps} />;
    case "examChoice":
      return <ExamChoiceStep {...props} choices={view.examChoices} subject={subject} />;
    case "level":
      return view.examSubjects.length > 1 ? (
        <SubjectsLevelStep
          {...props}
          initialKnown={readKnownSubjects(view.goal.details)}
          subject={subject}
          subjects={view.examSubjects}
        />
      ) : (
        <LevelStep
          {...props}
          initialLevel={readLevelChoice(view.goal.details)}
          subject={subject}
          testMinutes={view.quickTestMinutes}
        />
      );
    default:
      return step satisfies never;
  }
}

/** The goal's deck as this read reports it reaches every wait the screen opens. */
export function OnboardingStepScreen(props: Parameters<typeof StepScreen>[0]) {
  return (
    <ClaimedDeckProvider warmUp={props.view.warmUp}>
      <OnboardingScreenTop key={props.step} />
      <StepScreen {...props} />
    </ClaimedDeckProvider>
  );
}

function StepScreen({
  actions,
  onAnswer,
  onPlacementDone,
  openStop,
  pending,
  plan,
  profile,
  routes,
  run,
  step,
  toToday,
  view,
}: {
  actions: OnboardingActions;
  onAnswer: (input: OnboardingAnswer) => Promise<boolean>;
  onPlacementDone: (attemptId?: string) => Promise<boolean>;
  openStop: OpenStop;
  pending: boolean;
  plan: {
    audience?: GoalAudience | null;
    buddy?: LearnBuddy | null;
    initialPlan: RevealedPlan | null;
  };
  profile: ProfileStepState;
  routes: OnboardingRoutes;
  run: GenerationRun | null;
  step: PathOnboardingStep;
  toToday: () => void;
  view: PathOnboardingView;
}) {
  const subject = getGoalSubject(view.goal, useAppLocale());
  const props = { onAnswer, pending };

  usePreloadedDeck({ readDeck: actions.readWarmUp, warmUpId: run?.warmUpId });

  useEffect(() => {
    void profileStep.load();
  }, []);

  const wait = {
    firstLesson: getFirstLesson({
      read: view.firstLesson,
      readGenerationId: view.generationId,
      run,
    }),
    lessonHref: routes.lesson,
    library: view.libraryCourse
      ? { course: view.libraryCourse, href: routes.course(view.libraryCourse) }
      : null,
  };

  if (isQuestionStep(step)) {
    return <QuestionStepScreen {...props} step={step} subject={subject} view={view} />;
  }

  if (isProfileQuestion(step)) {
    return (
      <Suspense>
        <LoadedProfileStep
          {...profile}
          key={step}
          onAnswer={onAnswer}
          pending={pending}
          step={step}
          view={view}
        />
      </Suspense>
    );
  }

  switch (step) {
    case "buddy":
      return <BuddyStep {...props} />;
    case "placement":
      return (
        <PlacementStepScreen
          actions={actions}
          onDone={onPlacementDone}
          run={run}
          subject={subject}
          view={view}
        />
      );
    case "plan": {
      const audience = plan.audience === undefined ? view.goal.audience : plan.audience;

      return (
        <PlanReveal
          {...wait}
          actions={actions}
          buddy={plan.buddy}
          builtAudience={audience?.built}
          goalId={view.goal.id}
          goalName={view.goal.displayName}
          initialPlan={plan.initialPlan}
          openStop={openStop}
          run={run}
          toToday={toToday}
        />
      );
    }
    default:
      return null;
  }
}
