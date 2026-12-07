"use client";

import { decidePlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { useRouter } from "@/i18n/navigation";
import { type QuestionWriting } from "@/lib/questions/question-writing";
import { TEST_OUT_RESULT_PARAM, TEST_OUT_RUN_PARAM } from "@/lib/test-out/test-out-params";
import { requestTestOutWriting } from "@/lib/test-out/test-out-writing";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type GenerationFailure } from "@zoonk/learn/generation/generation-run";
import { TestOutPreparing } from "@zoonk/learn/questions/test-out-preparing";
import {
  type TestOutRecord,
  TestOutRun,
  type TestOutTest,
} from "@zoonk/learn/questions/test-out-run";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { submitTestOutAction } from "./test-out-actions";

type TestOutPage = { chapterId: string; chapterTitle: string; closeHref: string; goalId: string };

/** `stopped`: the followed run ended without the questions. */
type TestOutWriting = QuestionWriting | { status: "stopped" };

function getFailure(writing: TestOutWriting | null): GenerationFailure | null {
  if (writing?.status === "failed") {
    return "notStarted";
  }

  return writing?.status === "stopped" ? "generation" : null;
}

/** Cache invalidation re-renders this address, which must find the saved result instead of redirecting away. */
function showResultInAddress(requestId: string) {
  const query = new URLSearchParams(globalThis.location.search);
  query.delete(TEST_OUT_RUN_PARAM);
  query.set(TEST_OUT_RESULT_PARAM, requestId);
  globalThis.history.replaceState(null, "", `?${query.toString()}`);
}

export function TestOutClient({
  buddy,
  lessonsLeft,
  page,
  recorded,
  test,
}: {
  buddy: LearnBuddy;
  lessonsLeft: number | null;
  page: TestOutPage;
  recorded: TestOutRecord | null;
  test: TestOutTest | null;
}) {
  const target = { chapterId: page.chapterId, goalId: page.goalId };

  return (
    <TestOutRun
      buddy={buddy}
      chapterTitle={page.chapterTitle}
      closeHref={page.closeHref}
      draftKey={`test-out:${page.goalId}:${page.chapterId}`}
      lessonsLeft={lessonsLeft}
      onSubmit={async (input) => {
        showResultInAddress(input.requestId);
        return submitTestOutAction(target, input);
      }}
      onUndo={(changeId) => decidePlanChangeAction(page.goalId, { changeId, status: "undone" })}
      recorded={recorded}
      test={test}
    />
  );
}

/**
 * Reads the page again once the run is ready, which then shows the test. A page that still has no
 * questions after that read follows a run that ended without them, such as one that failed before
 * runs said so, and `onEndedEmpty` says it stopped.
 */
function WritingTestOut({
  generationId,
  onEndedEmpty,
  page,
}: {
  generationId: string;
  onEndedEmpty: () => void;
  page: TestOutPage;
}) {
  const router = useRouter();
  const target = { chapterId: page.chapterId, goalId: page.goalId };
  const [isReading, startReading] = useTransition();
  const [hasRead, setHasRead] = useState(false);
  const endedEmpty = useEffectEvent(onEndedEmpty);

  useEffect(() => {
    if (hasRead && !isReading) {
      endedEmpty();
    }
  }, [hasRead, isReading]);

  const run = useWorkflowRun({
    generationId,
    kind: "testOutQuestions",
    onReady: () =>
      startReading(() => {
        router.refresh();
        setHasRead(true);
      }),
    restart: async () => {
      const writing = await requestTestOutWriting(target);

      if (writing.status === "ready") {
        router.refresh();
      }

      return writing.status === "writing" ? writing.generationId : null;
    },
  });

  return (
    <TestOutPreparing
      chapterTitle={page.chapterTitle}
      closeHref={page.closeHref}
      limit={null}
      onStart={() => run.retry?.()}
      run={run}
      starting={false}
    />
  );
}

export function TestOutPreparingClient({
  generationId,
  page,
}: {
  generationId: string | null;
  page: TestOutPage;
}) {
  const router = useRouter();

  const [writing, setWriting] = useState<TestOutWriting | null>(
    generationId ? { generationId, status: "writing" } : null,
  );

  const [isPending, startTransition] = useTransition();

  const start = () =>
    startTransition(async () => {
      const result = await requestTestOutWriting({
        chapterId: page.chapterId,
        goalId: page.goalId,
      }).catch((): QuestionWriting => ({ status: "failed" }));

      if (result.status === "ready") {
        router.refresh();
      }

      setWriting(result);
    });

  if (writing?.status === "writing") {
    return (
      <WritingTestOut
        generationId={writing.generationId}
        onEndedEmpty={() => setWriting({ status: "stopped" })}
        page={page}
      />
    );
  }

  const failure = getFailure(writing);

  return (
    <TestOutPreparing
      chapterTitle={page.chapterTitle}
      closeHref={page.closeHref}
      limit={writing?.status === "refused" ? writing.limit : null}
      onStart={start}
      run={failure && !isPending ? { failure, retry: start, status: "failed", steps: {} } : null}
      starting={isPending || writing?.status === "ready"}
    />
  );
}
