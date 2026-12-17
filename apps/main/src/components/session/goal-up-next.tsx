"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { readMockWriting } from "@/lib/mocks/read-mock-writing";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { type StopWait } from "@/lib/session/session-stop-param";
import { deferMockAction } from "@/lib/session/stop-actions";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { getFightId, useSkipStop, useStartStop } from "@/lib/session/use-stop-taps";
import { useOpenSession } from "@/lib/session/use-study-navigation";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type GoalNextStudy, findSetStop } from "@zoonk/learn/session/set-stops";
import { UpNext } from "@zoonk/learn/session/up-next";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type ComponentProps, useState } from "react";

const EXIT_HREF = "/today";

type Came = { from: GoalNextStudy; next: GoalNextStudy; stop: GoalStop };

/** What a tap's answer brought is drawn at once, until the screen reads the goal again. */
function useCameBack({
  goalId,
  next,
  rereads,
}: {
  goalId: string;
  next: GoalNextStudy;
  rereads: boolean;
}) {
  const router = useRouter();
  const openSession = useOpenSession();
  const [came, setCame] = useState<Came | null>(null);

  const onNext = (answer: GoalNext) => {
    const stop =
      answer.status === "study" ? findSetStop(answer, ({ key }) => key === answer.nextKey) : null;

    if (answer.status !== "study" || !stop) {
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
function getAlternative({ review }: GoalNextStudy, stop: GoalStop): GoalStop | null {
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
 * then takes what there is, and after a failure it's "Try again", which can start a new run.
 */
function useStopWriting({
  generationId,
  goalId,
  wait,
}: {
  generationId: string | null;
  goalId: string;
  wait: StopWait | null;
}) {
  const [last, setLast] = useState<{ end: WritingEnd; run: string | null } | null>(null);
  const end = last?.run === generationId ? last.end : null;

  if (!wait || end) {
    return { end, writing: null };
  }

  const run = {
    onReady: () => setLast({ end: "written", run: generationId }),
    onStopped: () => setLast({ end: "failed", run: generationId }),
  };

  if (wait === "questions") {
    return { end, writing: { kind: "challengeQuestions" as const, ...run } };
  }

  if (wait === "essay") {
    return { end, writing: { kind: "writingPrompt" as const, ...run } };
  }

  return {
    end,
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
  | "availability"
  | "extra"
  | "generationId"
  | "hosted"
  | "lesson"
  | "lessonKind"
  | "notWritten"
  | "story"
  | "warmUp"
>;

/**
 * Up next as Main opens, skips and waits for it, on the session's own screen (`rereads`) and as the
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
  next: GoalNextStudy;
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

  const { end, writing } = useStopWriting({
    generationId: facts.generationId ?? null,
    goalId,
    wait: stop.paper?.requested ? "mockPaper" : currentWait,
  });

  const startStop = useStartStop({ onNext });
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
        start: (started) =>
          startStop(
            { fightId: getFightId(started), goalId, stopKey: started.key },
            { afterWriting: (end !== null && started.key === stop.key) || undefined },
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
      key={stop.key}
      next={next}
      stop={stop}
      writing={writing}
    />
  );
}
