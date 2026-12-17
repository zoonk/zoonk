import { AuthGateScreen } from "@/components/auth-gate";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { getAnswersHref } from "@/lib/essays/answers-href";
import { getWritingAttempt } from "@zoonk/core/exams/essays/get-writing-attempt";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AnswerClient } from "./answer-client";

type Props = PageProps<"/[lang]/essay/answers/[attemptId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Your answer") };
}

async function AnswerContent({ params }: Props) {
  const { attemptId } = await params;

  const [result, currentGoalId] = await Promise.all([
    getWritingAttempt(attemptId),
    getActiveGoalId(),
  ]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/essay/answers/${attemptId}`} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { attempt, goalId } = result;
  const answersHref = getAnswersHref({ currentGoalId, goalId, writing: attempt.writing });

  return (
    <MainLearnProvider>
      <DrawnMath content={attempt}>
        <AnswerClient answer={attempt} answersHref={answersHref} />
      </DrawnMath>
    </MainLearnProvider>
  );
}

/** The bar holds Rewrite, which the newest version of an answer offers. */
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

export default function AnswerPage(props: Props) {
  return (
    <Suspense fallback={<AnswerSkeleton />}>
      <AnswerContent {...props} />
    </Suspense>
  );
}
