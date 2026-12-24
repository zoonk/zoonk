import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getWritingAttempt } from "@zoonk/core/exams/essays/get-writing-attempt";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { type RouteProps } from "../i18n/route-props";
import { getAnswersHref } from "../lib/essays/answers-href";
import { AnswerClient } from "./answer-client";

type Props = RouteProps<"attemptId">;

export async function getAnswerMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Your answer") };
}

/** Kept for the learner's browser, so a link's prefetch draws the answer; progress and plan writes expire it. */
async function loadAnswer(attemptId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getWritingAttempt(attemptId);
}

async function AnswerContent({ params }: Props) {
  const { attemptId } = await params;

  const [result, currentGoalId] = await Promise.all([loadAnswer(attemptId), getActiveGoalId()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/essay/answers/${attemptId}`} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { attempt } = result;
  const answersHref = getAnswersHref({ currentGoalId, ...attempt });

  return (
    <LearnerProvider>
      <DrawnMath content={attempt}>
        <AnswerClient answer={attempt} answersHref={answersHref} />
      </DrawnMath>
    </LearnerProvider>
  );
}

function AnswerSkeleton() {
  return (
    <TaskSkeleton menu title={<Skeleton className="h-4 w-40" />}>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-1.5 w-full rounded-xs" />
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <Skeleton className="h-5.5 w-24 rounded-sm" />
        <Skeleton className="h-8 w-4/5" />
        <Skeleton className="h-24 w-full" />
      </div>
    </TaskSkeleton>
  );
}

export function AnswerPage(props: Props) {
  return (
    <Suspense fallback={<AnswerSkeleton />}>
      <AnswerContent {...props} />
    </Suspense>
  );
}
