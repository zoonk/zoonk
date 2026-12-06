"use client";

import { startCourseFormAction } from "@/app/[lang]/(app)/(onboarding)/start/course-start-actions";
import {
  CourseStartBlockedAction,
  CourseStartFailureNote,
} from "@/components/public/course-start-failure";
import { isStartBlocked } from "@/components/public/course-start-remedy";
import { hasAccount } from "@/components/public/no-account-note";
import { type CourseStartFailure, useCourseStart } from "@/components/public/use-course-start";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { CHAPTER_PARAM, LOCALE_FIELD, MINUTES_PARAM } from "@/lib/public/public-hrefs";
import { type LimitWords, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useGoalLimitGateWords } from "@zoonk/learn/onboarding/goal-errors";
import {
  ONBOARDING_ACTION_LINK_CLASS,
  OnboardingBottomBar,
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
  toLevelAnswer,
} from "@zoonk/learn/onboarding/steps/level-choices";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type StartTarget = {
  chapter: { id: string; title: string } | null;
  course: { id: string; quickTestMinutes: number; title: string };
  dailyMinutes: number | null;
  languageNote: string | null;
};

type PlanChapter = { id: string; lessons: number; title: string };

const PREVIEW_CHAPTERS = 4;

const PLAN_PREVIEW_ID = "course-start-plan";

function PlanPreview({ chapters }: { chapters: PlanChapter[] }) {
  const t = useExtracted();
  const lessons = chapters.reduce((total, chapter) => total + chapter.lessons, 0);
  const more = chapters.length - PREVIEW_CHAPTERS;

  return (
    <section aria-labelledby={PLAN_PREVIEW_ID} className="flex flex-col gap-1">
      <h2
        className="text-muted-foreground font-mono text-xs leading-5 tabular-nums"
        id={PLAN_PREVIEW_ID}
      >
        {t(
          "{chapters, plural, one {# chapter} other {# chapters}} · {lessons, plural, one {# lesson} other {# lessons}}",
          { chapters: chapters.length, lessons },
        )}
      </h2>

      <ol className="flex flex-col [&>li+li]:border-t">
        {chapters.slice(0, PREVIEW_CHAPTERS).map((chapter, index) => (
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
}: Omit<StartTarget, "dailyMinutes"> & { asksLevel: boolean; gate: LimitWords | null }) {
  const t = useExtracted();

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
          {t(
            "Your plan starts at this chapter and follows the course from there, in the time you have each day.",
          )}
        </OnboardingDescription>
      </OnboardingHeading>
    );
  }

  if (asksLevel) {
    return (
      <OnboardingHeading>
        <OnboardingSubject>{course.title}</OnboardingSubject>
        <OnboardingTitle>{t("How much do you already know?")}</OnboardingTitle>
        {languageNote && <OnboardingDescription>{languageNote}</OnboardingDescription>}
      </OnboardingHeading>
    );
  }

  return (
    <OnboardingHeading>
      <OnboardingTitle>{course.title}</OnboardingTitle>
      <OnboardingDescription>
        {languageNote ?? t("Your plan follows this course, in the time you have each day.")}
      </OnboardingDescription>
    </OnboardingHeading>
  );
}

/** Without JavaScript the form starts a whole course without a level, and onboarding asks it. */
function CourseStartForm({
  children,
  chapter,
  course,
  dailyMinutes,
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
  const accountNote = hasAccount(useLearnerSummary()) ? null : note;

  const { failure, pending, start, startWithLevel } = useCourseStart({
    chapterId: chapter?.id,
    courseId: course.id,
    dailyMinutes,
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
        <OnboardingBottomBar note={failure ? barNote : accountNote}>
          {blocked && failure ? (
            <CourseStartBlockedAction failure={failure} />
          ) : (
            <TaskActions>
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
                {t("Build my plan")}
              </OnboardingPrimaryButton>
            </TaskActions>
          )}
        </OnboardingBottomBar>
      }
    >
      <StartHeading
        asksLevel={!blockedOnOpen}
        chapter={chapter}
        course={course}
        gate={blocked ? gate : null}
        languageNote={languageNote}
      />

      <form action={startCourseFormAction} className="flex flex-1 flex-col gap-6" id={formId}>
        <input name="courseId" type="hidden" value={course.id} />
        <input name={LOCALE_FIELD} type="hidden" value={locale} />
        {chapter && <input name={CHAPTER_PARAM} type="hidden" value={chapter.id} />}
        {dailyMinutes && <input name={MINUTES_PARAM} type="hidden" value={dailyMinutes} />}

        {!blocked && dailyMinutes && (
          <p className="text-muted-foreground -mt-2 text-sm">
            {t(
              "{minutes, plural, one {# minute} other {# minutes}} a day. You can change it later.",
              { minutes: dailyMinutes },
            )}
          </p>
        )}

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
  dailyMinutes,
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
      dailyMinutes={dailyMinutes}
      initialFailure={initialFailure}
      languageNote={languageNote}
      level={level}
      note={note}
    >
      <LevelChoiceList onChange={setLevel} testMinutes={course.quickTestMinutes} value={level} />
    </CourseStartForm>
  );
}

/** Opening or leaving the page creates nothing; only the button's tap starts the course. */
export function CourseStartScreen({
  chapter,
  chapters,
  course,
  dailyMinutes,
  initialFailure,
  languageNote,
  note,
}: StartTarget & {
  chapters: PlanChapter[];
  initialFailure: CourseStartFailure | null;
  note: React.ReactNode;
}) {
  return (
    <OnboardingFrame>
      {chapter ? (
        <CourseStartForm
          chapter={chapter}
          course={course}
          dailyMinutes={dailyMinutes}
          initialFailure={initialFailure}
          languageNote={languageNote}
          note={note}
        >
          <PlanPreview chapters={chapters} />
        </CourseStartForm>
      ) : (
        <CourseLevelStart
          course={course}
          dailyMinutes={dailyMinutes}
          initialFailure={initialFailure}
          languageNote={languageNote}
          note={note}
        />
      )}
    </OnboardingFrame>
  );
}
