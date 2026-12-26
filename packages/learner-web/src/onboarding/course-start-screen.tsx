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
import { CHAPTER_PARAM, LOCALE_FIELD } from "../lib/goals/goal-start-hrefs";
import { readHeldGoals } from "../lib/goals/held-goals";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { startCourseFormAction } from "./course-start-actions";

type StartTarget = {
  chapter: { id: string; title: string } | null;
  course: { id: string; instrument: PlayedInstrument; quickTestMinutes: number; title: string };
  languageNote: string | null;
};

/** The course from the picked chapter on: its next few chapters and how much there is in all. */
type StartPlan = {
  chapterCount: number;
  lessonCount: number;
  shown: { id: string; title: string }[];
};

const PLAN_PREVIEW_ID = "course-start-plan";

function PlanPreview({ plan: { chapterCount, lessonCount, shown } }: { plan: StartPlan }) {
  const t = useExtracted();
  const more = chapterCount - shown.length;

  return (
    <section aria-labelledby={PLAN_PREVIEW_ID} className="flex flex-col gap-1">
      <h2
        className="text-muted-foreground font-mono text-xs leading-5 tabular-nums"
        id={PLAN_PREVIEW_ID}
      >
        {t(
          "{chapters, plural, one {# chapter} other {# chapters}} · {lessons, plural, one {# lesson} other {# lessons}}",
          { chapters: chapterCount, lessons: lessonCount },
        )}
      </h2>

      <ol className="flex flex-col [&>li+li]:border-t">
        {shown.map((chapter, index) => (
          <li className="flex items-start gap-3 py-2.5 text-sm leading-6" key={chapter.id}>
            <span className="text-faint w-4 shrink-0 font-mono text-xs leading-6 tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0 font-medium">{chapter.title}</span>
          </li>
        ))}
      </ol>

      {more > 0 && (
        <p className="text-muted-foreground pl-7 text-sm">
          {t("{count, plural, one {and # more chapter} other {and # more chapters}}", {
            count: more,
          })}
        </p>
      )}
    </section>
  );
}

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
  const locale = useAppLocale();
  const isMounted = useIsMounted();
  const learner = useLearnerSummary();
  const accountNote = hasAccount(learner) ? null : note;

  const { failure, pending, start, startWithLevel } = useCourseStart({
    chapterId: chapter?.id,
    courseId: course.id,
    initialFailure,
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
        <input name="courseId" type="hidden" value={course.id} />
        <input name={LOCALE_FIELD} type="hidden" value={locale} />
        {chapter && <input name={CHAPTER_PARAM} type="hidden" value={chapter.id} />}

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
