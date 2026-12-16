import { AuthGateScreen } from "@/components/auth-gate";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { getAnswersHref } from "@/lib/essays/answers-href";
import { getWritingAttempt } from "@zoonk/core/exams/essays/get-writing-attempt";
import { getWrittenSubjectPages } from "@zoonk/core/view-models/syllabus/get-written-subject-pages";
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
  const result = await getWritingAttempt(attemptId);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/essay/answers/${attemptId}`} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { attempt, goalId } = result;
  const answersHref = getAnswersHref(await getWrittenSubjectPages(goalId), attempt.writing);

  return (
    <MainLearnProvider>
      <DrawnMath content={attempt}>
        <AnswerClient answer={attempt} answersHref={answersHref} />
      </DrawnMath>
    </MainLearnProvider>
  );
}

export default function AnswerPage(props: Props) {
  return (
    <Suspense
      fallback={
        <TaskSkeleton menu title={<Skeleton className="h-4 w-40" />}>
          <Skeleton className="h-24 w-full" />
        </TaskSkeleton>
      }
    >
      <AnswerContent {...props} />
    </Suspense>
  );
}
