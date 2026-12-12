"use client";

import { switchGoal } from "@/app/[lang]/(app)/(learn)/_components/switch-goal";
import {
  getSecondaryStartControlClassName,
  getStartControlClassName,
} from "@/components/public/public-start";
import { Link, useRouter } from "@/i18n/navigation";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { type LearnerSummaryGoal } from "@zoonk/core/learner/summary/learner-summary-contract";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import {
  type ReactNode,
  createContext,
  use,
  useEffect,
  useSyncExternalStore,
  useTransition,
} from "react";
import { CourseGoals, useCourseGoals } from "./course-goals";
import { type CourseProgress } from "./course-progress-contract";

type ProgressScope = { courseId: string; lessonId: string | null };

const ProgressKeyContext = createContext<string | null>(null);

/** Held for the tab's life, so a page shown again starts from what it showed last while it reads again. */
const progressByKey = new Map<string, CourseProgress>();
const pendingKeys = new Set<string>();

/** A page shown again while its earlier read was out: one fresh read follows that one. */
const rereadKeys = new Set<string>();

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getProgressUrl({ courseId, lessonId }: ProgressScope): string {
  const path = `/api/learner/courses/${encodeURIComponent(courseId)}/progress`;
  return lessonId ? `${path}?lesson=${encodeURIComponent(lessonId)}` : path;
}

function toProgress(body: unknown): CourseProgress | null {
  return isJsonObject(body) && typeof body.lessonStarted === "boolean"
    ? { lessonStarted: body.lessonStarted }
    : null;
}

/** A read asked for while the same one is out runs again once it settles, so a page shown again gets a fresh answer. */
async function readProgress({ key, url }: { key: string; url: string }): Promise<void> {
  if (pendingKeys.has(key)) {
    rereadKeys.add(key);
    return;
  }

  pendingKeys.add(key);

  const progress = await fetch(url, { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then(toProgress, () => null);

  pendingKeys.delete(key);

  if (progress) {
    progressByKey.set(key, progress);
    listeners.forEach((listener) => listener());
  }

  if (rereadKeys.delete(key)) {
    void readProgress({ key, url });
  }
}

function useCourseProgress(): CourseProgress | null {
  const key = use(ProgressKeyContext);

  return useSyncExternalStore(
    subscribe,
    () => (key ? (progressByKey.get(key) ?? null) : null),
    () => null,
  );
}

/**
 * Read again each time the page shows, since the router keeps a page it left. Keyed by the learner and
 * their sign-in, so one learner's answer never shows for another.
 */
export function CourseProgressScope({
  children,
  courseId,
  lessonId,
}: ProgressScope & { children: ReactNode }) {
  const learner = useLearnerSummary();
  const identity = learner.status === "ready" ? learner.summary.identity : null;
  const url = getProgressUrl({ courseId, lessonId });
  const key = identity && lessonId ? `${identity.userId} ${identity.signedInAt} ${url}` : null;

  useEffect(() => {
    if (key) {
      void readProgress({ key, url });
    }
  }, [key, url]);

  return <ProgressKeyContext value={key}>{children}</ProgressKeyContext>;
}

function courseGoal(goals: LearnerSummaryGoal[], courseId: string): LearnerSummaryGoal | null {
  return (
    goals.find((goal) => goal.startCourseIds?.includes(courseId) ?? goal.courseId === courseId) ??
    null
  );
}

/**
 * Goes where the plan is, so it never waits on the start page's redirect: its setup while questions
 * are left, or Today, after making the goal the one the tabs show.
 */
export function CourseContinueLink({
  children,
  className,
  courseId,
  secondary = false,
}: {
  /** What follows the label, such as the public site's chevron. */
  children?: ReactNode;
  /** In place of the app's start control, as the public site's bar draws its button. */
  className?: string;
  courseId: string;
  /** Beside the page's own main action, such as a lesson's start. */
  secondary?: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const switchFailed = t("We couldn't switch goals. Try again.");
  const goal = courseGoal(useCourseGoals().goals, courseId);
  const [isPending, startTransition] = useTransition();

  if (!goal) {
    return null;
  }

  const label = t("Continue your plan");

  const controlClassName =
    className ?? (secondary ? getSecondaryStartControlClassName() : getStartControlClassName());

  if (goal.isSettingUp || goal.isActive) {
    return (
      <Link className={controlClassName} href={goal.isSettingUp ? `/start/${goal.id}` : "/today"}>
        {label}
        {children}
      </Link>
    );
  }

  const continueGoal = () => {
    startTransition(async () => {
      const { data } = await safeAsync(() => answerHere(switchGoal(goal.id), openingHere()));
      const switched = data ?? "failed";

      if (switched === "left") {
        return;
      }

      if (switched === "failed" || !switched.answer) {
        showErrorToast(switchFailed);
        return;
      }

      router.push("/today");
    });
  };

  return (
    <Button
      busy={isPending}
      className={controlClassName}
      onClick={continueGoal}
      size="lg"
      variant={secondary ? "outline" : "default"}
    >
      {label}
      {children}
    </Button>
  );
}

/**
 * Until the summary answers, a browser whose session hint says it holds a session keeps the start
 * out of sight in its own room, so a learner never sees "Start course" turn into "Continue your plan".
 */
export function CourseGoalSwitch({
  continueLink,
  courseId,
  startLinks,
}: {
  continueLink: ReactNode;
  courseId: string;
  startLinks: ReactNode;
}) {
  const learner = useLearnerSummary();
  const goal = courseGoal(useCourseGoals().goals, courseId);

  if (learner.status === "ready") {
    return goal ? continueLink : startLinks;
  }

  return (
    <span className={cn("contents", learner.status === "not-loaded" && "signed-in:invisible")}>
      {startLinks}
    </span>
  );
}

export function CourseBarLabel({
  children,
  courseId,
  title,
}: {
  children: ReactNode;
  courseId: string;
  title: string;
}) {
  const state = useCourseGoals();
  const learner = useLearnerSummary();
  const goal = courseGoal(state.goals, courseId);

  if (learner.status === "not-loaded") {
    return <span className="signed-in:invisible contents">{children}</span>;
  }

  return !goal && state.goals.length > 0 ? (
    <CourseGoals {...state} courseTitle={title} />
  ) : (
    children
  );
}

export function CourseStartLabel() {
  const t = useExtracted();
  const { full, goals } = useCourseGoals();

  if (full) {
    return t("Continue");
  }

  return goals.length > 0 ? t("Add course") : t("Start course");
}

const LESSON_VERSION_CLASS = "col-start-1 row-start-1 flex min-w-0 flex-col";

export function LessonProgressSwitch({
  continueLesson,
  question,
}: {
  continueLesson: ReactNode;
  question: ReactNode;
}) {
  const started = useCourseProgress()?.lessonStarted ?? false;

  return (
    <div className="grid">
      <div className={cn(LESSON_VERSION_CLASS, started && "invisible")} inert={started}>
        {question}
      </div>

      {started && <div className={LESSON_VERSION_CLASS}>{continueLesson}</div>}
    </div>
  );
}
