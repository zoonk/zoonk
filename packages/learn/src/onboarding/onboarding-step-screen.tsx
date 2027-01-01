"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import {
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type LessonLimit } from "../_components/help-limit-notice";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { findGivenAnswer } from "./_utils/answered-step";
import { getExamTarget } from "./_utils/onboarding-view-reads";
import { QUESTION_STEPS } from "./_utils/opened-steps";
import {
  startDate,
  startKnownSubjects,
  startLevel,
  startReason,
  startTarget,
} from "./_utils/question-starts";
import {
  type InitialTest,
  type OnboardingActions,
  type OnboardingAnswer,
  type OnboardingRoutes,
  type OpenStop,
  type RevealedPlan,
} from "./onboarding-actions";
import { BuddyStep } from "./steps/buddy-step";
import { CountryStep } from "./steps/country-step";
import { DateStep } from "./steps/date-step";
import { ExamChoiceStep } from "./steps/exam-choice-step";
import { PlacementStepScreen } from "./steps/placement-step-screen";
import { PlanReveal } from "./steps/plan-reveal";
import { ProfileStepScreen, type ProfileStepState } from "./steps/profile-step";
import { JobStep, LevelStep, TextStep } from "./steps/question-steps";
import { ReasonStep } from "./steps/reason-step";
import { SubjectsLevelStep } from "./steps/subjects-level-step";
import { type WaitStop } from "./steps/wait-run";

type QuestionStep = (typeof QUESTION_STEPS)[number];

function isQuestionStep(step: OnboardingStep): step is QuestionStep {
  return QUESTION_STEPS.some((question) => question === step);
}

function QuestionStepScreen({
  given,
  onAnswer,
  pending,
  step,
  view,
}: {
  given: readonly OnboardingAnswer[];
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
  step: QuestionStep;
  view: OnboardingView;
}) {
  const props = { onAnswer, pending };
  const start = { given, view };

  switch (step) {
    case "contentCountry":
      return (
        <CountryStep
          {...props}
          {...view.contentCountry}
          exam={view.goal.kind === "exam"}
          language={view.goal.language}
        />
      );
    case "reason":
      return (
        <ReasonStep
          {...props}
          initialReason={startReason(start)}
          reasons={view.languageAim?.reasons ?? []}
          targetLanguage={view.goal.targetLanguage}
          targetRegion={view.goal.targetRegion}
        />
      );
    case "target":
      return view.examJobs.length > 0 ? (
        <JobStep {...props} initialValue={startTarget(start)} jobs={view.examJobs} key={step} />
      ) : (
        <TextStep
          {...props}
          initialValue={startTarget(start)}
          key={step}
          question={getExamTarget(view.goal.details)}
        />
      );
    case "targetDate":
      return (
        <DateStep
          {...props}
          booked={view.bookedExam}
          dateProblem={view.dateProblem}
          exam={view.examDays}
          initialDate={startDate(start)}
          timeZone={view.goal.timezone}
        />
      );
    case "examChoice":
      return <ExamChoiceStep {...props} choices={view.examChoices} />;
    case "level":
      return view.examSubjects.length > 1 ? (
        <SubjectsLevelStep
          {...props}
          initialKnown={startKnownSubjects(start)}
          subjects={view.examSubjects}
        />
      ) : (
        <LevelStep
          {...props}
          initialLevel={startLevel(start)}
          instrument={view.instrument}
          isLanguage={view.goal.kind === "language"}
          testMinutes={view.quickTestMinutes}
        />
      );
    default:
      return step satisfies never;
  }
}

export function OnboardingStepScreen(props: Parameters<typeof StepScreen>[0]) {
  useScreenAtTop(props.step);
  return <StepScreen {...props} />;
}

function StepScreen({
  actions,
  firstLesson,
  given,
  initialTest,
  lessonLimit,
  lessonStop,
  onAnswer,
  onPlacementDone,
  onTailor,
  openStop,
  pending,
  plan,
  profile,
  routes,
  run,
  step,
  subject,
  toLearn,
  view,
}: {
  actions: OnboardingActions;
  firstLesson: GenerationFirstLesson | null;
  given: readonly OnboardingAnswer[];
  initialTest: InitialTest | null;
  lessonLimit: LessonLimit | null;
  lessonStop: WaitStop | null;
  onAnswer: (input: OnboardingAnswer) => Promise<boolean>;
  onPlacementDone: (attemptId?: string) => Promise<boolean>;
  onTailor?: () => void;
  openStop: OpenStop;
  pending: boolean;
  plan: {
    audience?: GoalAudience | null;
    buddy?: LearnBuddy | null;
    initialPlan: RevealedPlan | null;
    onAsking: (asking: OnboardingView) => void;
    tailor: boolean;
  };
  profile: ProfileStepState;
  routes: OnboardingRoutes;
  run: GenerationRun | null;
  step: OnboardingStep;
  subject: string;
  toLearn: () => void;
  view: OnboardingView;
}) {
  const props = { onAnswer, pending };

  if (isQuestionStep(step)) {
    return <QuestionStepScreen {...props} given={given} step={step} view={view} />;
  }

  if (isProfileQuestion(step)) {
    return (
      <ProfileStepScreen
        {...profile}
        key={step}
        onAnswer={onAnswer}
        pending={pending}
        step={step}
        view={view}
      />
    );
  }

  switch (step) {
    case "buddy":
      return (
        <BuddyStep
          initialBuddy={findGivenAnswer(given, "buddy")?.buddy ?? plan.buddy ?? null}
          onContinue={(buddy) => void onAnswer({ buddy, question: "buddy" })}
          pending={pending}
        />
      );
    case "placement":
      return (
        <PlacementStepScreen
          actions={actions}
          initialTest={initialTest}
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
          actions={actions}
          builtAudience={audience?.built}
          firstLesson={firstLesson}
          goal={view.goal}
          guide={view.guide}
          initialPlan={plan.initialPlan}
          lessonHref={(lessonId) => routes.lesson({ goalId: view.goal.id, lessonId })}
          lessonLimit={lessonLimit}
          lessonStop={lessonStop}
          onAsking={plan.onAsking}
          onTailor={onTailor}
          openStop={openStop}
          planRevealed={view.planRevealed}
          run={run}
          examFacts={{
            subjects: view.examSubjects.map(({ name, shortName }) => shortName ?? name),
            worth: view.examWorth,
          }}
          subject={subject}
          tailor={plan.tailor}
          toLearn={toLearn}
        />
      );
    }
    default:
      return null;
  }
}
