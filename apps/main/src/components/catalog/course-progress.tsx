"use client";

import { getStartControlClassName } from "@/components/public/public-start";
import { type LearnerSummaryGoal } from "@zoonk/core/learner/summary/learner-summary-contract";
import { switchGoal } from "@zoonk/learner-web/frame/switch-goal";
import { Link, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  Fragment,
  type ReactNode,
  createContext,
  use,
  useEffect,
  useSyncExternalStore,
  useTransition,
} from "react";
import { type CourseProgress } from "./course-progress-contract";

type ProgressScope = { courseId: string; lessonId: string };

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
  return `/api/learner/courses/${encodeURIComponent(courseId)}/progress?lesson=${encodeURIComponent(lessonId)}`;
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
  const key = identity ? `${identity.userId} ${identity.signedInAt} ${url}` : null;

  useEffect(() => {
    if (key) {
      void readProgress({ key, url });
    }
  }, [key, url]);

  return <ProgressKeyContext value={key}>{children}</ProgressKeyContext>;
}

export function useCourseGoal(courseId: string, forStart = false): LearnerSummaryGoal | null {
  const learner = useLearnerSummary();

  return learner.status === "ready"
    ? (learner.summary.goals.find((goal) =>
        forStart && goal.startCourseIds
          ? goal.startCourseIds.includes(courseId)
          : goal.courseId === courseId,
      ) ?? null)
    : null;
}

/**
 * Goes where the plan is, so it never waits on the start page's redirect: its setup while questions
 * are left, or Learn, after making the goal the one the tabs show.
 */
export function CourseContinueLink({
  children,
  className,
  courseId,
  job,
}: {
  /** What follows the label, such as the public site's chevron. */
  children?: ReactNode;
  /** In place of the app's start control, as the public site's bar draws its button. */
  className?: string;
  courseId: string;
  /** The exam's job this continues, whose name leads, since a learner can have a plan for each. */
  job?: { goal: LearnerSummaryGoal; name: string };
}) {
  const t = useExtracted();
  const router = useRouter();
  const switchFailed = t("We couldn’t switch goals. Try again.");
  const courseGoal = useCourseGoal(courseId, true);
  const goal = job?.goal ?? courseGoal;
  const [isPending, startTransition] = useTransition();

  if (!goal) {
    return null;
  }

  const label = job ? (
    <span>
      {keepDashes(job.name)}
      <small>{t("Continue your plan")}</small>
    </span>
  ) : (
    t("Continue your plan")
  );

  const controlClassName = className ?? getStartControlClassName();

  if (goal.isSettingUp || goal.isActive) {
    return (
      <Link className={controlClassName} href={goal.isSettingUp ? `/start/${goal.id}` : "/learn"}>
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

      router.push("/learn");
    });
  };

  return (
    <Button busy={isPending} className={controlClassName} onClick={continueGoal} size="lg">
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
  const goal = useCourseGoal(courseId, true);

  if (learner.status === "ready") {
    return goal ? continueLink : startLinks;
  }

  return (
    <span className={cn("contents", learner.status === "not-loaded" && "signed-in:invisible")}>
      {startLinks}
    </span>
  );
}

/**
 * An exam's page starts each of its jobs, phases or papers by name. The ones a learner has a plan for
 * continue it in the same place; a plan for none of these names stands for them all.
 */
export function CourseJobSwitch({
  continueLink,
  courseId,
  jobs,
}: {
  continueLink: ReactNode;
  courseId: string;
  jobs: readonly { id: string; link: ReactNode; name: string }[];
}) {
  const t = useExtracted();
  const learner = useLearnerSummary();

  const goals =
    learner.status === "ready"
      ? learner.summary.goals.filter((goal) => goal.startCourseIds?.includes(courseId))
      : [];

  const isForNone =
    goals.length > 0 && !jobs.some(({ id }) => goals.some((goal) => goal.examJobId === id));

  return (
    <div
      aria-label={t("Start course")}
      className={cn(
        "st-jobs",
        goals.length > 0 && "st-jobs-planned",
        learner.status === "not-loaded" && "signed-in:invisible",
      )}
      role="group"
    >
      {isForNone
        ? continueLink
        : jobs.map(({ id, link, name }) => {
            const goal = goals.find(({ examJobId }) => examJobId === id);

            return goal ? (
              <CourseContinueLink
                className="st-cstart-go st-job-go st-job-mine"
                courseId={courseId}
                job={{ goal, name }}
                key={id}
              >
                <ChevronRightIcon aria-hidden="true" />
              </CourseContinueLink>
            ) : (
              <Fragment key={id}>{link}</Fragment>
            );
          })}
    </div>
  );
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
