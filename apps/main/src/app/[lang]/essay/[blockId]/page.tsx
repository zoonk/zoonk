import { getEssay } from "@zoonk/core/exams/essays/get-essay";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getOwnStudyBlock } from "@zoonk/core/sessions/get-study-block";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { AuthGateScreen } from "@zoonk/learner-web/components/auth-gate";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { TaskStudyBlockSkip } from "@zoonk/learner-web/components/session/task-study-block-skip";
import { getAnswersHref } from "@zoonk/learner-web/lib/essays/answers-href";
import { readBlockSkip } from "@zoonk/learner-web/lib/session/read-stop-skip";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { EssayClient } from "./essay-client";
import { WritingStartClient } from "./writing-start-client";

type Props = PageProps<"/[lang]/essay/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Writing practice") };
}

function EssaySkeleton() {
  return (
    <TaskSkeleton menu title={<Skeleton className="h-4 w-40" />}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-5/6" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-32 w-full" />
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-24 w-full" />
      </div>
    </TaskSkeleton>
  );
}

/**
 * A writing block before its question is admitted, read from the learner's own block: the page
 * shows what the server says, never what an address claims.
 */
async function getUnadmittedWriting(blockId: string) {
  const owned = await getOwnStudyBlock(blockId);

  if (owned.status !== "ready") {
    return null;
  }

  const { block } = owned.detail;

  if (!block.writingAvailability) {
    return null;
  }

  const task = {
    minutes: block.estimatedMinutes,
    title: block.title,
    writingTask: block.writingTask ?? null,
  };

  const initial =
    block.writingAvailability?.status === "tomorrow"
      ? ({ status: "limitReached", task } as const)
      : ({ status: "unasked" } as const);

  return { initial, task };
}

async function EssayContent({ params }: Pick<Props, "params">) {
  const { blockId } = await params;

  const [result, skip, currentGoalId] = await Promise.all([
    getEssay({ blockId }),
    readBlockSkip(blockId),
    getActiveGoalId(),
  ]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/essay/${blockId}`} />;
  }

  const unadmitted = result.status === "notFound" ? await getUnadmittedWriting(blockId) : null;

  if (unadmitted) {
    return (
      <MainLearnProvider>
        <TaskStudyBlockSkip offer={skip}>
          <WritingStartClient blockId={blockId} {...unadmitted} />
        </TaskStudyBlockSkip>
      </MainLearnProvider>
    );
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { essay } = result;
  const answersHref = getAnswersHref({ currentGoalId, ...essay });

  return (
    <MainLearnProvider>
      <TaskStudyBlockSkip offer={skip}>
        <DrawnMath content={essay}>
          <EssayClient answersHref={answersHref} essay={essay} />
        </DrawnMath>
      </TaskStudyBlockSkip>
    </MainLearnProvider>
  );
}

export default function EssayPage({ params }: Props) {
  return (
    <Suspense fallback={<EssaySkeleton />}>
      <EssayContent params={params} />
    </Suspense>
  );
}
