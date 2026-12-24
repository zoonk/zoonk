import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getEssay } from "@zoonk/core/exams/essays/get-essay";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getOwnStudyBlock } from "@zoonk/core/sessions/get-study-block";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { type RouteProps } from "../i18n/route-props";
import { getAnswersHref } from "../lib/essays/answers-href";
import { readBlockSkip } from "../lib/session/read-stop-skip";
import { EssayClient } from "./essay-client";
import { EssaySkeleton } from "./essay-skeleton";
import { WritingStartClient } from "./writing-start-client";

type Props = RouteProps<"blockId">;

export async function getEssayMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Writing practice") };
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

/**
 * A started essay is kept for the learner's browser, so a link's prefetch draws the question and its
 * draft; `EssayClient` reads it again after a write. One not started yet is read on each visit.
 */
async function loadStartedEssay(blockId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  const result = await getEssay({ blockId });
  return result.status === "ready" ? result : null;
}

async function EssayContent({ params }: Pick<Props, "params">) {
  const { blockId } = await params;

  const [started, skip, currentGoalId] = await Promise.all([
    loadStartedEssay(blockId),
    readBlockSkip(blockId),
    getActiveGoalId(),
  ]);

  const result = started ?? (await getEssay({ blockId }));

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={`/essay/${blockId}`} />;
  }

  const unadmitted = result.status === "notFound" ? await getUnadmittedWriting(blockId) : null;

  if (unadmitted) {
    return (
      <LearnerProvider>
        <TaskStudyBlockSkip offer={skip}>
          <WritingStartClient blockId={blockId} {...unadmitted} />
        </TaskStudyBlockSkip>
      </LearnerProvider>
    );
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { essay } = result;
  const answersHref = getAnswersHref({ currentGoalId, ...essay });

  return (
    <LearnerProvider>
      <TaskStudyBlockSkip offer={skip}>
        <DrawnMath content={essay}>
          <EssayClient answersHref={answersHref} essay={essay} />
        </DrawnMath>
      </TaskStudyBlockSkip>
    </LearnerProvider>
  );
}

export function EssayPage({ params }: Props) {
  return (
    <Suspense fallback={<EssaySkeleton />}>
      <EssayContent params={params} />
    </Suspense>
  );
}
