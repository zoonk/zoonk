"use client";

import { type TestOutScope } from "@zoonk/core/learner/test-out/test-out-contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type GenerationFailure, type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { TestOutPreparing } from "@zoonk/learn/questions/test-out-preparing";
import {
  type TestOutRecord,
  TestOutRun,
  type TestOutTest,
} from "@zoonk/learn/questions/test-out-run";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { TEST_OUT_RUN_PARAM } from "@zoonk/learner-web/lib/test-out/test-out-params";
import {
  type TestOutOpening,
  openTestOutFromBrowser,
} from "@zoonk/learner-web/lib/test-out/test-out-writing";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { decidePlanChangeAction } from "@zoonk/learner-web/plan/journey-actions";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useState, useTransition } from "react";
import { answerTestOutAction, finishTestOutAction } from "./test-out-actions";

type TestOutPage = {
  closeHref: string;
  goalId: string;
  scope: TestOutScope;
  testOutId: string;
  /** What the test covers: a chapter's name, or a language and its level. */
  title: string;
};

function failedRun(failure: GenerationFailure, retry: () => void): GenerationRun {
  return { failure, retry, status: "failed", steps: {} };
}

export function TestOutClient({
  buddy,
  lessonsAhead,
  page,
  recorded,
  test,
}: {
  buddy: LearnBuddy;
  lessonsAhead: number;
  page: TestOutPage;
  recorded: TestOutRecord | null;
  test: TestOutTest | null;
}) {
  const sitting = { goalId: page.goalId, testOutId: page.testOutId };

  return (
    <TestOutRun
      buddy={buddy}
      closeHref={page.closeHref}
      lessonsAhead={lessonsAhead}
      onAnswer={(answer) =>
        answerTestOutAction(sitting, { ...answer, timeZone: getLocalTimeZone() })
      }
      onFinish={() => finishTestOutAction(sitting)}
      onUndo={(changeId) => decidePlanChangeAction(page.goalId, { changeId, status: "undone" })}
      recorded={recorded}
      test={test}
      title={page.title}
    />
  );
}

/** Shows the new sitting the learner's Start opened, its questions written or being written. */
function useOpenAgain(page: TestOutPage) {
  const router = useRouter();

  return async function openAgain(): Promise<TestOutOpening | null> {
    const opened = await untilNavigation(openTestOutFromBrowser(page)).catch(
      (): TestOutOpening => ({ status: "failed" }),
    );

    if (opened === LEFT) {
      return null;
    }

    if (opened.status === "started") {
      const query = opened.generationId ? `?${TEST_OUT_RUN_PARAM}=${opened.generationId}` : "";
      router.replace(`/test-out/${opened.testOutId}${query}`);
    }

    return opened;
  };
}

/**
 * Reads the page again once the run is ready, which then shows the test. A page still without
 * questions after that read follows a run that ended without them: it shows the failure, and Try
 * again starts writing again.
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
  const openAgain = useOpenAgain(page);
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
      const opened = await openAgain();
      return opened?.status === "started" ? opened.generationId : null;
    },
  });

  return (
    <TestOutPreparing
      closeHref={page.closeHref}
      limit={null}
      onStart={() => run.retry?.()}
      run={hasRead && !isReading ? failedRun("generation", onStartAgain) : run}
      starting={false}
      title={page.title}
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
  const openAgain = useOpenAgain(page);
  const [opened, setOpened] = useState<TestOutOpening | null>(null);
  const [isPending, startTransition] = useTransition();
  const writing = opened?.status === "started" ? opened.generationId : generationId;

  const start = () =>
    startTransition(async () => {
      setOpened(await openAgain().catch((): TestOutOpening => ({ status: "failed" })));
    });

  if (writing) {
    return <WritingTestOut generationId={writing} key={writing} onStartAgain={start} page={page} />;
  }

  return (
    <TestOutPreparing
      closeHref={page.closeHref}
      limit={opened?.status === "refused" ? opened.limit : null}
      onStart={start}
      run={
        opened && opened.status !== "started" && opened.status !== "refused" && !isPending
          ? failedRun("notStarted", start)
          : null
      }
      starting={isPending || opened?.status === "started"}
      title={page.title}
    />
  );
}
