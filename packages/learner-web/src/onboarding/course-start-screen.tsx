"use client";

import { type LimitWords, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useGoalLimitGateWords } from "@zoonk/learn/onboarding/goal-errors";
import {
  ONBOARDING_ACTION_LINK_CLASS,
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSubject,
  OnboardingTitle,
} from "@zoonk/learn/onboarding/onboarding-frame";
import {
  type LevelChoice,
  LevelChoiceList,
  type PlayedInstrument,
  toLevelAnswer,
  useLevelTitle,
} from "@zoonk/learn/onboarding/steps/level-choices";
import { GoalSlots } from "@zoonk/learn/shell/goal-slots";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  CourseStartBlockedAction,
  CourseStartFailureNote,
} from "../components/course-start/course-start-failure";
import { isStartBlocked } from "../components/course-start/course-start-remedy";
import {
  type CourseStartFailure,
  useCourseStart,
} from "../components/course-start/use-course-start";
import { hasAccount } from "../lib/auth/has-account";
import { CHAPTER_PARAM, JOB_PARAM, LOCALE_FIELD } from "../lib/goals/goal-start-hrefs";
import { readHeldGoals } from "../lib/goals/held-goals";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { startCourseFormAction } from "./course-start-actions";
import { PlanPreview, type StartPlan } from "./course-start-plan-preview";

type StartTarget = {
  chapter: { id: string; title: string } | null;
  course: {
    id: string;
    instrument: PlayedInstrument;
    isLanguage: boolean;
    /** One of the exam's jobs, phases or papers, which its title already says. */
    job: string | null;
    quickTestMinutes: number;
    title: string;
  };
  languageNote: string | null;
};

function StartHeading({
  asksLevel,
  chapter,
  course,
  gate,
  languageNote,
}: StartTarget & { asksLevel: boolean; gate: LimitWords | null }) {
  const t = useExtracted();
  const levelTitle = useLevelTitle(course.instrument);

  if (gate) {
    return (
      <div role="status">
        <OnboardingHeading>
          <OnboardingSubject>{chapter?.title ?? course.title}</OnboardingSubject>
          <OnboardingTitle>{gate.title ?? course.title}</OnboardingTitle>
          {gate.line && (
            <OnboardingDescription className={cn(gate.provisional && "invisible")}>
              {gate.line}
            </OnboardingDescription>
          )}
        </OnboardingHeading>
      </div>
    );
  }

  if (chapter) {
    return (
      <OnboardingHeading>
        <OnboardingSubject>{course.title}</OnboardingSubject>
        <OnboardingTitle>{chapter.title}</OnboardingTitle>
        <OnboardingDescription>
          {t("Your plan starts at this chapter and follows the course from there.")}
        </OnboardingDescription>
      </OnboardingHeading>
    );
  }

  if (asksLevel) {
    return (
      <OnboardingHeading>
        <OnboardingSubject>{course.title}</OnboardingSubject>
        <OnboardingTitle>{levelTitle}</OnboardingTitle>
        {languageNote && <OnboardingDescription>{languageNote}</OnboardingDescription>}
      </OnboardingHeading>
    );
  }

  return (
    <OnboardingHeading>
      <OnboardingTitle>{course.title}</OnboardingTitle>
      <OnboardingDescription>
        {languageNote ?? t("Your plan follows this course.")}
      </OnboardingDescription>
    </OnboardingHeading>
  );
}

/** What the form sends without JavaScript. */
function StartFields({ chapter, course }: Pick<StartTarget, "chapter" | "course">) {
  const locale = useAppLocale();

  return (
    <>
      <input name="courseId" type="hidden" value={course.id} />
      <input name={LOCALE_FIELD} type="hidden" value={locale} />
      {chapter && <input name={CHAPTER_PARAM} type="hidden" value={chapter.id} />}
      {course.job && <input name={JOB_PARAM} type="hidden" value={course.job} />}
    </>
  );
}

/** Without JavaScript the form starts a whole course without a level, and onboarding asks it. */
function CourseStartForm({
  children,
  chapter,
  course,
  initialFailure,
  languageNote,
  level,
  note,
}: StartTarget & {
  children: React.ReactNode;
  initialFailure: CourseStartFailure | null;
  level?: LevelChoice | null;
  note: React.ReactNode;
}) {
  const t = useExtracted();
  const formId = useId();
  const isMounted = useIsMounted();
  const learner = useLearnerSummary();
  const accountNote = hasAccount(learner) ? null : note;

  const { failure, pending, start, startWithLevel } = useCourseStart({
    chapterId: chapter?.id,
    courseId: course.id,
    initialFailure,
    job: course.job,
  });

  const startHere = () => (level ? startWithLevel(toLevelAnswer(level).level) : start());
  const blocked = isStartBlocked(failure);
  const blockedOnOpen = isStartBlocked(useLiveLimit(initialFailure));

  const gate = useGoalLimitGateWords(
    blocked && failure?.status === "limitReached" ? failure : null,
  );

  const barNote = failure && !blocked && (
    <CourseStartFailureNote
      actionClassName={ONBOARDING_ACTION_LINK_CLASS.other}
      className="w-full max-w-none items-stretch lg:items-end"
      failure={failure}
      onRetry={startHere}
      secondaryActionClassName={ONBOARDING_ACTION_LINK_CLASS.other}
    />
  );

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions note={failure ? barNote : accountNote}>
          {blocked && failure ? (
            <CourseStartBlockedAction failure={failure} />
          ) : (
            <OnboardingPrimaryButton
              busy={pending}
              disabled={isMounted && level === null}
              form={formId}
              onClick={(event) => {
                event.preventDefault();
                startHere();
              }}
              type="submit"
            >
              {t("Continue")}
            </OnboardingPrimaryButton>
          )}
        </OnboardingActions>
      }
    >
      <StartHeading
        asksLevel={!blockedOnOpen}
        chapter={chapter}
        course={course}
        gate={blocked ? gate : null}
        languageNote={languageNote}
      />

      {blocked && failure?.status === "limitReached" && failure.reason === "activeGoals" && (
        <GoalSlots
          goals={readHeldGoals(learner)}
          waiting={{
            label: t({
              description:
                "Under the dashed slot of the goal or course the learner tried to start, beside the goals that fill every slot.",
              message: "New goal",
            }),
            name: course.title,
          }}
        />
      )}

      <form action={startCourseFormAction} className="flex flex-1 flex-col gap-6" id={formId}>
        <StartFields chapter={chapter} course={course} />

        {!blocked && children}

        {pending && (
          <span className="sr-only" role="status">
            {t("Starting your plan…")}
          </span>
        )}
      </form>
    </OnboardingColumn>
  );
}

function CourseLevelStart({
  course,
  initialFailure,
  languageNote,
  note,
}: Omit<StartTarget, "chapter"> & {
  initialFailure: CourseStartFailure | null;
  note: React.ReactNode;
}) {
  const [level, setLevel] = useState<LevelChoice | null>(null);

  return (
    <CourseStartForm
      chapter={null}
      course={course}
      initialFailure={initialFailure}
      languageNote={languageNote}
      level={level}
      note={note}
    >
      <LevelChoiceList
        instrument={course.instrument}
        isLanguage={course.isLanguage}
        onChange={setLevel}
        testMinutes={course.quickTestMinutes}
        value={level}
      />
    </CourseStartForm>
  );
}

/** Opening or leaving the page creates nothing; only the button's tap starts the course. */
export function CourseStartScreen({
  chapter,
  course,
  initialFailure,
  languageNote,
  note,
}: Omit<StartTarget, "chapter"> & {
  chapter: (NonNullable<StartTarget["chapter"]> & { plan: StartPlan }) | null;
  initialFailure: CourseStartFailure | null;
  note: React.ReactNode;
}) {
  return (
    <OnboardingFrame>
      {chapter ? (
        <CourseStartForm
          chapter={chapter}
          course={course}
          initialFailure={initialFailure}
          languageNote={languageNote}
          note={note}
        >
          <PlanPreview plan={chapter.plan} />
        </CourseStartForm>
      ) : (
        <CourseLevelStart
          course={course}
          initialFailure={initialFailure}
          languageNote={languageNote}
          note={note}
        />
      )}
    </OnboardingFrame>
  );
}
