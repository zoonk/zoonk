"use client";

import { decidePlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { useRouter } from "@/i18n/navigation";
import { type QuestionWriting } from "@/lib/questions/question-writing";
import { TEST_OUT_RESULT_PARAM, TEST_OUT_RUN_PARAM } from "@/lib/test-out/test-out-params";
import { requestTestOutWriting } from "@/lib/test-out/test-out-writing";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type GenerationFailure, type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { TestOutPreparing } from "@zoonk/learn/questions/test-out-preparing";
import {
  type TestOutRecord,
  TestOutRun,
  type TestOutTest,
} from "@zoonk/learn/questions/test-out-run";
import { useState, useTransition } from "react";
import { submitTestOutAction } from "./test-out-actions";

type TestOutPage = { chapterId: string; chapterTitle: string; closeHref: string; goalId: string };

function failedRun(failure: GenerationFailure, retry: () => void): GenerationRun {
  return { failure, retry, status: "failed", steps: {} };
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
 * Reads the page again once the run is ready, which then shows the test. A page still without
 * questions after that read follows a run that ended without them, such as one that failed before
 * runs said so: it shows the failure, and Try again starts writing again.
 */
function WritingTestOut({
  generationId,
  onStartAgain,
  page,
}: {
  generationId: string;
  onStartAgain: () => void;
  page: TestOutPage;
}) {
  const router = useRouter();
  const target = { chapterId: page.chapterId, goalId: page.goalId };
  const [isReading, startReading] = useTransition();
  const [hasRead, setHasRead] = useState(false);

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
      run={hasRead && !isReading ? failedRun("generation", onStartAgain) : run}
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

  const [writing, setWriting] = useState<QuestionWriting | null>(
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
        key={writing.generationId}
        onStartAgain={start}
        page={page}
      />
    );
  }

  return (
    <TestOutPreparing
      chapterTitle={page.chapterTitle}
      closeHref={page.closeHref}
      limit={writing?.status === "refused" ? writing.limit : null}
      onStart={start}
      run={writing?.status === "failed" && !isPending ? failedRun("notStarted", start) : null}
      starting={isPending || writing?.status === "ready"}
    />
  );
}
