import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainFinishedChapterMaps } from "@/components/learn/main-finished-chapter-map";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { redirect } from "@/i18n/navigation";
import { getCurrentGoal } from "@/lib/learn/current-goal";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import {
  TEST_OUT_FROM_SESSION_PARAM,
  TEST_OUT_RESULT_PARAM,
  TEST_OUT_RUN_PARAM,
} from "@/lib/test-out/test-out-params";
import { getChapterTestOut } from "@zoonk/core/learner/test-out/get-chapter-test-out";
import { getRecordedTestOut } from "@zoonk/core/learner/test-out/get-recorded-test-out";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { findPlanChapter } from "./_utils/plan-chapter";
import { TestOutClient, TestOutPreparingClient } from "./test-out-client";

type Props = PageProps<"/[lang]/test-out/[chapterId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  // Not the bare "Test out": that message is also the plan's compact action in @zoonk/learn, and
  // this catalog's wording would replace it there.
  return { robots: { follow: false, index: false }, title: t("Chapter test") };
}

async function loadPlanChapter({ chapterId, goalId }: { chapterId: string; goalId: string }) {
  const result = await getGoalPath(goalId);

  if (result.status !== "ready") {
    return null;
  }

  return findPlanChapter({ chapterId, phases: result.plan.phases });
}

async function loadTestOut({
  chapterId,
  goalId,
  resultId,
}: {
  chapterId: string;
  goalId: string;
  resultId: string | null;
}) {
  const recorded = resultId
    ? await getRecordedTestOut({ chapterId, goalId, requestId: resultId })
    : null;

  if (recorded?.status === "ready") {
    return { recorded: recorded.result, status: "recorded" as const };
  }

  return getChapterTestOut({ chapterId, goalId });
}

type RecordedTestOut = Extract<
  Awaited<ReturnType<typeof getRecordedTestOut>>,
  { status: "ready" }
>["result"];

function toRecord(recorded: RecordedTestOut) {
  return {
    changeId: recorded.canUndo ? recorded.changeId : null,
    correct: recorded.correct,
    passed: recorded.passed,
    skippedLessons: recorded.lessonsSkipped,
    total: recorded.total,
    undone: recorded.undone,
  };
}

async function TestOutBody({ params, searchParams }: Props) {
  const t = await getExtracted();

  const [{ chapterId, lang }, query, goal] = await Promise.all([
    params,
    searchParams,
    getCurrentGoal(),
  ]);

  if (!goal) {
    redirect({ href: "/today", locale: lang });
    return null;
  }

  const resultId = query[TEST_OUT_RESULT_PARAM];

  const [result, chapter, buddy] = await Promise.all([
    loadTestOut({
      chapterId,
      goalId: goal.id,
      resultId: typeof resultId === "string" ? resultId : null,
    }),
    loadPlanChapter({ chapterId, goalId: goal.id }),
    getLearnerBuddy(),
  ]);

  if (result.status === "nothingToSkip") {
    redirect({ href: `/content/chapters/${chapterId}`, locale: lang });
    return null;
  }

  if (result.status !== "ready" && result.status !== "recorded") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const page = {
    chapterId,
    chapterTitle: chapter?.title ?? t("This chapter"),
    closeHref: query[TEST_OUT_FROM_SESSION_PARAM] ? "/today" : `/content/chapters/${chapterId}`,
    goalId: goal.id,
  };

  if (result.status === "ready" && result.testOut.questions.length === 0) {
    const run = query[TEST_OUT_RUN_PARAM];

    return (
      <TestOutPreparingClient generationId={typeof run === "string" ? run : null} page={page} />
    );
  }

  // Sending the answers reads this page again as their recorded result. One tree for both keeps
  // the run mounted, so the result it just got back still tells what the test earned.
  return (
    <DrawnMath content={result.status === "ready" ? result.testOut.questions : null}>
      <StoryHostView>
        <TestOutClient
          buddy={buddy}
          lessonsLeft={chapter?.lessonsLeft ?? null}
          page={page}
          recorded={result.status === "recorded" ? toRecord(result.recorded) : null}
          test={
            result.status === "ready"
              ? {
                  passMark: result.testOut.passMark,
                  questions: result.testOut.questions,
                  trueFalseLabels: result.testOut.trueFalseLabels,
                }
              : null
          }
        />
      </StoryHostView>
    </DrawnMath>
  );
}

function TestOutSkeleton() {
  return (
    <TaskSkeleton
      actions={<Skeleton className="h-11 w-36 shrink-0 rounded-lg" />}
      aside={
        <>
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </>
      }
      menu
      progress
      title={<Skeleton className="h-4 w-40" />}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-5.5 w-48 rounded-sm lg:hidden" />
        <Skeleton className="ml-auto h-3 w-10" />
      </div>
      <QuestionSkeleton />
    </TaskSkeleton>
  );
}

export default function TestOutPage(props: Props) {
  return (
    <Suspense fallback={<TestOutSkeleton />}>
      <MainLearnProvider>
        <MainFinishedChapterMaps>
          <TestOutBody {...props} />
        </MainFinishedChapterMaps>
      </MainLearnProvider>
    </Suspense>
  );
}
