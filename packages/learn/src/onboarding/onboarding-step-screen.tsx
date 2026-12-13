"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { useAppLocale } from "../_utils/locale";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { ClaimedDeckProvider, usePreloadedDeck } from "../wait/wait-deck";
import { findGivenAnswer } from "./_utils/answered-step";
import { getExamTarget } from "./_utils/onboarding-view-reads";
import {
  startDate,
  startFollowUps,
  startKnownSubjects,
  startLevel,
  startPurpose,
  startReason,
  startRole,
  startTarget,
} from "./_utils/question-starts";
import { getGoalSubject } from "./goal-subject";
import {
  type InitialTest,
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
import { PlacementStepScreen } from "./steps/placement-step-screen";
import { PlanReveal } from "./steps/plan-reveal";
import { ProfileStepScreen, type ProfileStepState } from "./steps/profile-step";
import {
  type FollowUpPage,
  FollowUpsStep,
  LevelStep,
  PurposeStep,
  TextStep,
} from "./steps/question-steps";
import { ReasonStep } from "./steps/reason-step";
import { RoleStep } from "./steps/role-step";
import { SubjectsLevelStep } from "./steps/subjects-level-step";
import { getFirstLesson } from "./steps/wait-run";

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
  followUp,
  given,
  onAnswer,
  pending,
  step,
  subject,
  view,
}: {
  followUp: FollowUpPage;
  given: readonly OnboardingAnswer[];
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
  step: QuestionStep;
  subject: string;
  view: PathOnboardingView;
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
          subject={subject}
        />
      );
    case "purpose":
      return <PurposeStep {...props} initialPurpose={startPurpose(start)} subject={subject} />;
    case "role":
      return (
        <RoleStep
          {...props}
          initialRole={startRole(start)}
          purpose={view.goal.details.purpose === "careerChange" ? "careerChange" : "work"}
          subject={subject}
        />
      );
    case "reason":
      return (
        <ReasonStep
          {...props}
          initialReason={startReason(start)}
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
          initialValue={startTarget(start)}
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
          initialDate={startDate(start)}
          timeZone={view.goal.timezone}
          subject={subject}
        />
      );
    case "followUps":
      return (
        <FollowUpsStep
          {...props}
          initialAnswers={startFollowUps(start)}
          page={followUp}
          questions={view.followUps}
          subject={subject}
        />
      );
    case "examChoice":
      return <ExamChoiceStep {...props} choices={view.examChoices} subject={subject} />;
    case "level":
      return view.examSubjects.length > 1 ? (
        <SubjectsLevelStep
          {...props}
          initialKnown={startKnownSubjects(start)}
          subject={subject}
          subjects={view.examSubjects}
        />
      ) : (
        <LevelStep
          {...props}
          initialLevel={startLevel(start)}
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
  followUp,
  given,
  initialTest,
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
  followUp: FollowUpPage;
  given: readonly OnboardingAnswer[];
  initialTest: InitialTest | null;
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
    return (
      <QuestionStepScreen
        {...props}
        followUp={followUp}
        given={given}
        step={step}
        subject={subject}
        view={view}
      />
    );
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
          {...props}
          initialBuddy={findGivenAnswer(given, "buddy")?.buddy ?? plan.buddy ?? null}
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
