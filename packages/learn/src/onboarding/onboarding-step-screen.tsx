"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import {
  type OnboardingAnswerInput,
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useAppLocale } from "../_utils/locale";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { ClaimedDeckProvider, usePreloadedDeck } from "../wait/wait-deck";
import { getExamTarget, readKnownSubjects } from "./_utils/onboarding-view-reads";
import { getGoalSubject } from "./goal-subject";
import {
  type OnboardingActions,
  type OnboardingRoutes,
  type RevealPlanActions,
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
import { type LessonOpening, ProfileStepScreen, type ProfileStepState } from "./steps/profile-step";
import { FollowUpsStep, LevelStep, PurposeStep, TextStep } from "./steps/question-steps";
import { ReasonStep } from "./steps/reason-step";
import { RoleStep } from "./steps/role-step";
import { ScheduleStep } from "./steps/schedule-step";
import { SubjectsLevelStep } from "./steps/subjects-level-step";
import { type ScheduleDraft } from "./steps/use-schedule";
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

function isQuestionStep(step: OnboardingStep): step is QuestionStep {
  return QUESTION_STEPS.some((question) => question === step);
}

function QuestionStepScreen({
  onAnswer,
  pending,
  step,
  subject,
  view,
}: {
  onAnswer: (input: OnboardingAnswerInput) => void;
  pending: boolean;
  step: QuestionStep;
  subject: string;
  view: OnboardingView;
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
          initialDate={view.goal.targetDate}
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
  isGuest,
  onAnswer,
  onPlacementDone,
  onViewChange,
  pending,
  plan,
  profile,
  routes,
  run,
  schedule,
  step,
  toToday,
  view,
}: {
  actions: OnboardingActions;
  isGuest: boolean;
  onAnswer: (input: OnboardingAnswerInput) => Promise<boolean>;
  onPlacementDone: (attemptId?: string) => Promise<boolean>;
  /** A change made on a screen without answering it, such as the aim, read back. */
  onViewChange: (view: OnboardingView) => void;
  pending: boolean;
  plan: {
    audience?: GoalAudience | null;
    buddy?: LearnBuddy | null;
    initialPlan: RevealedPlan | null;
    planActions: RevealPlanActions;
  };
  profile: ProfileStepState & { lessonOpening: LessonOpening };
  routes: OnboardingRoutes;
  schedule: { draft: ScheduleDraft | null; onChangeDate: (draft: ScheduleDraft) => void };
  run: GenerationRun | null;
  step: OnboardingStep;
  toToday: () => void;
  view: OnboardingView;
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
    return <QuestionStepScreen {...props} step={step} subject={subject} view={view} />;
  }

  if (isProfileQuestion(step)) {
    return (
      <ProfileStepScreen
        {...profile}
        key={step}
        lessonHref={
          wait.firstLesson?.status === "ready" ? routes.lesson(wait.firstLesson.id) : null
        }
        onAnswer={onAnswer}
        pending={pending}
        step={step}
        view={view}
      />
    );
  }

  switch (step) {
    case "schedule":
      return (
        <ScheduleStep
          {...props}
          {...wait}
          buddy={plan.buddy}
          // Its answers are for one date, so a date saved while it shows asks them again.
          key={view.goal.targetDate ?? "none"}
          // An exam takes its notice's day when the learner gave none.
          dated={view.goal.targetDate !== null || view.goal.kind === "exam"}
          draft={schedule.draft}
          exam={view.goal.kind === "exam"}
          findTimeToCover={(week) => actions.findTimeToCover({ goalId: view.goal.id, ...week })}
          getTimeAdvice={(week) => actions.getTimeAdvice({ goalId: view.goal.id, ...week })}
          goal={view.goal}
          languageAim={view.languageAim}
          onChangeAim={async (aim) => {
            const changed = await actions.changeAim({ aim, goalId: view.goal.id });

            if (changed) {
              onViewChange(changed);
            }

            return changed !== null;
          }}
          onChangeDate={schedule.onChangeDate}
          planReadiness={view.planReadiness}
          readWarmUp={actions.readWarmUp}
          recommendedMinutes={view.recommendedMinutes}
          run={run}
          startsOnRecommended={view.startsOnRecommended}
          together={{
            count: view.goalIds.length,
            place: Math.max(0, view.goalIds.indexOf(view.goal.id)),
          }}
        />
      );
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
          goal={{
            audience:
              audience && plan.planActions.audience
                ? { ...audience, ...plan.planActions.audience }
                : null,
            displayName: view.goal.displayName,
            kind: view.goal.kind,
          }}
          goalId={view.goal.id}
          initialPlan={plan.initialPlan}
          isGuest={isGuest}
          planActions={plan.planActions}
          focusTestHref={routes.focusTest(view.goal.id)}
          planLinkHref={routes.planLink}
          run={run}
          signUpHref={routes.signUp}
          toToday={toToday}
        />
      );
    }
    default:
      return null;
  }
}
