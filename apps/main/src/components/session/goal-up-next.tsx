"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { readMockWriting } from "@/lib/mocks/read-mock-writing";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { type StopWait } from "@/lib/session/session-stop-param";
import { deferMockAction } from "@/lib/session/stop-actions";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { useSkipStop, useStartStop } from "@/lib/session/use-stop-taps";
import { useOpenSession } from "@/lib/session/use-study-navigation";
import { type GoalNext } from "@zoonk/core/sets/set-contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type ShownStop, getUpNext } from "@zoonk/learn/session/set-stops";
import { UpNext } from "@zoonk/learn/session/up-next";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type ComponentProps, useState } from "react";

const EXIT_HREF = "/today";

type Came = { from: GoalNext; next: GoalNext; shown: ShownStop };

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
    const shown = getUpNext(answer);

    if (!shown) {
      router.push(EXIT_HREF);
      return;
    }

    setCame({ from: next, next: answer, shown });

    if (rereads || shown.stop.wait) {
      openSession({ goalId, limit: null });
    }
  };

  return { came: came?.from === next ? came : null, onNext };
}

/** Another stop the learner can take while this one's lesson is written, or past the free lessons. */
function getAlternative(next: GoalNext, { stop }: ShownStop): ShownStop | null {
  const review = next.status === "set" ? next.review : null;

  return next.status === "set" &&
    review &&
    review.key !== stop.key &&
    (review.status === "todo" || review.status === "active")
    ? { setId: next.set.id, stop: review }
    : null;
}

/**
 * The run writing a mock's paper, a fight's questions or an essay's question, until it ends; then
 * Start takes what there is.
 */
function useStopWriting({ goalId, wait }: { goalId: string; wait: StopWait | null }) {
  const [ended, setEnded] = useState(false);
  const end = () => setEnded(true);

  if (!wait || ended) {
    return { ended, writing: null };
  }

  if (wait === "questions") {
    return { ended, writing: { kind: "challengeQuestions" as const, onEnded: end } };
  }

  if (wait === "essay") {
    return { ended, writing: { kind: "writingPrompt" as const, onEnded: end } };
  }

  return {
    ended,
    writing: {
      kind: "mockPaper" as const,
      onEnded: end,
      readRun: async () => {
        const { generationId, namespace, status } = await readMockWriting({
          goalId,
          planned: true,
        });

        if (status === "none") {
          end();
        }

        return generationId && namespace ? { id: generationId, namespace } : null;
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
  shown: opened,
  wait = null,
  ...facts
}: Facts & {
  goalId: string;
  next: GoalNext;
  rereads?: boolean;
  shown: ShownStop;
  /** What a stop that isn't a lesson waits for. */
  wait?: StopWait | null;
}) {
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const { came, onNext } = useCameBack({ goalId, next: read, rereads });
  const next = came?.next ?? read;
  const shown = came?.shown ?? opened;
  const { stop } = shown;
  const currentWait = came ? null : wait;

  const { ended, writing } = useStopWriting({
    goalId,
    wait: stop.paper?.requested ? "mockPaper" : currentWait,
  });

  const startStop = useStartStop({ onNext });
  const skipStop = useSkipStop({ onNext, surface: "nextStop" });
  const { extra, hosted, story } = facts;

  // What was read about the stop the screen opened with says nothing about the one that came back.
  const current = came ? { extra, hosted, story } : facts;
  const availability = current.availability ?? stop.hold;

  return (
    <UpNext
      {...current}
      actions={{
        defer: async ({ setId, stop: deferred }) => {
          const day = deferred.paper?.day ?? null;

          const result = await answerHere(
            noteAppWrite(deferMockAction({ day, goalId, setId, timeZone: getLocalTimeZone() })),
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
          const { data: saved } = await safeAsync(() => skipStop({ goalId, ...skipped }));

          if (!saved) {
            saveFailed();
          }
        },
        start: (started) =>
          startStop(
            { goalId, setId: started.setId, stopKey: started.stop.key },
            { afterWriting: (ended && started.stop.key === stop.key) || undefined },
          ),
      }}
      alternative={
        (current.lesson && current.lesson !== "ready") || availability || writing || stop.wait
          ? getAlternative(next, shown)
          : null
      }
      availability={availability}
      exitHref={EXIT_HREF}
      goalId={goalId}
      key={stop.key}
      next={next}
      shown={shown}
      writing={writing}
    />
  );
}
