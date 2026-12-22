"use client";

import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { getUpNext } from "@zoonk/learn/session/set-stops";
import { UpNext } from "@zoonk/learn/session/up-next";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type ComponentProps, useState } from "react";
import { useRouter } from "../../i18n/navigation";
import { noteAppWrite } from "../../lib/http/app-write-ledger";
import { readMockWriting } from "../../lib/mocks/read-mock-writing";
import { readLessonReadiness } from "../../lib/session/read-lesson-readiness";
import { type StopWait } from "../../lib/session/session-stop-param";
import { deferMockAction } from "../../lib/session/stop-actions";
import { answerHere, stayingHere } from "../../lib/session/tap-answer";
import { useSkipStop, useStartStop } from "../../lib/session/use-stop-taps";
import { useOpenSession } from "../../lib/session/use-study-navigation";

const EXIT_HREF = "/today";

type Came = { from: GoalNext; next: GoalNext; stop: GoalStop };

/** What a tap's answer brought is drawn at once, until the screen reads the goal again. */
function useCameBack({
  goalId,
  next,
  rereads,
}: {
  goalId: string;
  next: GoalNext;
  rereads: boolean;
}) {
  const router = useRouter();
  const openSession = useOpenSession();
  const [came, setCame] = useState<Came | null>(null);

  const onNext = (answer: GoalNext) => {
    const stop = getUpNext(answer);

    if (!stop) {
      router.push(EXIT_HREF);
      return;
    }

    setCame({ from: next, next: answer, stop });

    if (rereads || stop.wait) {
      openSession({ goalId, limit: null });
    }
  };

  return { came: came?.from === next ? came : null, onNext };
}

/** Another stop the learner can take while this one's lesson is written, or past the free lessons. */
function getAlternative(next: GoalNext, stop: GoalStop): GoalStop | null {
  const review = next.status === "study" ? next.review : null;

  return review &&
    review.key !== stop.key &&
    (review.status === "todo" || review.status === "active")
    ? review
    : null;
}

/** How the run a stop waits for ended; `written` also once nothing is writing it anymore. */
type WritingEnd = "failed" | "written";

/**
 * The run writing a mock's paper, a stop's questions or an essay's question, until it ends. Start
 * then takes what there is, and after a failure it's "Try again", which can start a new run. A start
 * that answers with another wait for the stop follows it afresh (`forget`), even under the same run,
 * as a mock's paper always is.
 */
function useStopWriting({
  generationId,
  goalId,
  stopKey,
  wait,
}: {
  generationId: string | null;
  goalId: string;
  stopKey: string;
  wait: StopWait | null;
}) {
  const [last, setLast] = useState<{ end: WritingEnd; run: string | null; stop: string } | null>(
    null,
  );

  const [attempt, setAttempt] = useState(0);
  const end = last?.run === generationId && last.stop === stopKey ? last.end : null;

  const forget = () => {
    setLast(null);
    setAttempt((count) => count + 1);
  };

  if (!wait || end) {
    return { attempt, end, forget, writing: null };
  }

  // A start that names no run for its questions or prompt has nothing writing them.
  if (wait !== "mockPaper" && !generationId) {
    return { attempt, end: "written" as const, forget, writing: null };
  }

  const run = {
    onReady: () => setLast({ end: "written", run: generationId, stop: stopKey }),
    onStopped: () => setLast({ end: "failed", run: generationId, stop: stopKey }),
  };

  if (wait === "questions") {
    return { attempt, end, forget, writing: { kind: "challengeQuestions" as const, ...run } };
  }

  if (wait === "essay") {
    return { attempt, end, forget, writing: { kind: "writingPrompt" as const, ...run } };
  }

  return {
    attempt,
    end,
    forget,
    writing: {
      kind: "mockPaper" as const,
      ...run,
      readRun: async () => {
        const {
          generationId: paperRun,
          namespace,
          status,
        } = await readMockWriting({ goalId, planned: true });

        if (status === "none") {
          run.onReady();
        }

        return paperRun && namespace ? { id: paperRun, namespace } : null;
      },
    },
  };
}

type Facts = Pick<
  ComponentProps<typeof UpNext>,
  "availability" | "extra" | "generationId" | "hosted" | "lesson" | "notWritten" | "story"
>;

/**
 * Up next as the app opens, skips and waits for it, on the session's own screen (`rereads`) and as the
 * last screen of a task's story.
 */
export function GoalUpNext({
  goalId,
  next: read,
  rereads = false,
  stop: opened,
  wait = null,
  ...facts
}: Facts & {
  goalId: string;
  next: GoalNext;
  rereads?: boolean;
  stop: GoalStop;
  /** What a stop that isn't a lesson waits for. */
  wait?: StopWait | null;
}) {
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const { came, onNext } = useCameBack({ goalId, next: read, rereads });
  const next = came?.next ?? read;
  const stop = came?.stop ?? opened;
  const currentWait = came ? null : wait;

  const { attempt, end, forget, writing } = useStopWriting({
    generationId: facts.generationId ?? null,
    goalId,
    stopKey: stop.key,
    wait: stop.paper?.requested ? "mockPaper" : currentWait,
  });

  const startStop = useStartStop({
    onNext,
    onWriting: (stopKey) => {
      if (stopKey === stop.key) {
        forget();
      }
    },
  });

  const skipStop = useSkipStop({ onNext, surface: "nextStop" });
  const { extra, hosted, story } = facts;

  // What was read about the stop the screen opened with says nothing about the one that came back.
  const shown = came ? { extra, hosted, story } : facts;
  const availability = shown.availability ?? stop.hold;

  return (
    <UpNext
      {...shown}
      {...(end === "failed" && { lesson: "failed" as const })}
      actions={{
        defer: async (day) => {
          const result = await answerHere(
            noteAppWrite(
              deferMockAction({ day, goalId, stopKey: stop.key, timeZone: getLocalTimeZone() }),
            ),
            stayingHere(),
          );

          if (typeof result === "string") {
            return result === "left";
          }

          if (!result.answer) {
            return false;
          }

          onNext(result.answer);
          return true;
        },
        readLesson: readLessonReadiness,
        refresh: () => router.refresh(),
        skip: async (skipped) => {
          const { data: saved } = await safeAsync(() => skipStop({ goalId, stop: skipped }));

          if (!saved) {
            saveFailed();
          }
        },
        start: ({ fightId, stopKey }) =>
          startStop(
            { fightId, goalId, stopKey },
            { afterWriting: (end !== null && stopKey === stop.key) || undefined },
          ),
      }}
      alternative={
        (shown.lesson && shown.lesson !== "ready") || availability || writing || stop.wait
          ? getAlternative(next, stop)
          : null
      }
      availability={availability}
      exitHref={EXIT_HREF}
      goalId={goalId}
      // Each wait the stop's start answers with is followed from its start, run and all.
      key={`${stop.key}:${attempt}`}
      next={next}
      stop={stop}
      writing={writing}
    />
  );
}
