"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link, useRouter } from "@/i18n/navigation";
import { type LessonRequest, useLessonWriting } from "@/lib/lessons/use-lesson-writing";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type LessonWaitingResult } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LessonNotWrittenNotice } from "@zoonk/learn/_components/lesson-not-written-notice";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { type LessonKind } from "@zoonk/learn/generation/generation-kinds";
import {
  type GenerationRun,
  UNNAMED_RUN,
  hasStopped,
  toAwaitedRun,
  toHeldRun,
} from "@zoonk/learn/generation/generation-run";
import { GenerationFailureNotice, GenerationWait } from "@zoonk/learn/generation/generation-wait";
import { useReportStopped } from "@zoonk/learn/generation/use-report-stopped";
import { useVisibleWait } from "@zoonk/learn/generation/use-visible-wait";
import { type NextStopLesson } from "@zoonk/learn/session/next-stop-screen";
import { useLessonReadiness } from "@zoonk/learn/session/use-lesson-readiness";
import { LessonWaitStatus } from "@zoonk/learn/wait/lesson-wait-status";
import { useReadyHold } from "@zoonk/learn/wait/use-ready-hold";
import { WaitContent, WaitScreen, WaitSlot, useWaitScreen } from "@zoonk/learn/wait/wait-screen";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { useState } from "react";
import { type ReadyAlternative, ReadyLesson } from "./lesson-ready-alternative";
import { LessonRouteFrame } from "./lesson-route-frame";
import {
  OpenAgain,
  RetryBar,
  StartLessonBar,
  WaitNote,
  type WaitState,
  useWaitWords,
} from "./lesson-wait-note";
import { useOpenWhenReady } from "./use-open-when-ready";

type LessonOutline = { description: string; estimatedMinutes: number; id: string; title: string };

type SavedLesson = Extract<LessonWaitingResult, { status: "ready" }>["state"]["status"] | null;

type LessonFrame = { goalId: string | null; exitHref: string; lesson: LessonOutline };

function WritingProgress({
  holding,
  kind,
  run,
  since,
}: {
  holding: boolean;
  kind: LessonKind;
  run: GenerationRun;
  since: number;
}) {
  const words = useWaitWords(kind);

  return (
    <GenerationWait
      doneLabel={holding ? words.ready : undefined}
      kind={kind}
      run={holding ? toHeldRun(run) : run}
      since={since}
    />
  );
}

/** Ready and held, the bar starts the lesson; before that it's the quiz's, or the screen's own. */
function WritingWaitBar({
  footer,
  holding,
  kind,
  onStart,
}: {
  footer?: React.ReactNode;
  holding: boolean;
  kind: LessonKind;
  onStart?: () => void;
}) {
  const { release, slotShown } = useWaitScreen();

  if (holding) {
    return <StartLessonBar busy={false} kind={kind} onStart={onStart ?? release} ready />;
  }

  if (footer || !slotShown) {
    return footer;
  }

  return (
    <TaskActionBar>
      <TaskActions>
        <WaitSlot />
      </TaskActions>
    </TaskActionBar>
  );
}

type Readiness = ReturnType<typeof useLessonReadiness>;

function WritingWait({
  alternative,
  asked,
  footer,
  frame,
  kind,
  readiness,
  warmUp,
  writing,
}: {
  alternative: ReadyAlternative | null;
  asked: boolean;
  footer?: React.ReactNode;
  frame: LessonFrame;
  kind: LessonKind;
  readiness: Readiness;
  warmUp: WarmUpDeck | null;
  writing: ReturnType<typeof useLessonWriting>;
}) {
  const since = useMountTime().getTime();

  const followed = useWorkflowRun({
    generationId: readiness.generationId,
    kind,
    onInterrupted: readiness.check,
    onReady: readiness.runEnded,
    restart: writing.restart,
  });

  useReportStopped({ onStopped: readiness.runEnded, run: followed });

  const run: GenerationRun =
    readiness.lesson === "failed"
      ? { failure: "generation", retry: writing.retry, status: "failed", steps: {} }
      : toAwaitedRun(readiness.generationId || readiness.written ? followed : UNNAMED_RUN);

  // A run's own "done" is a claim (an old run replays to its end): only the lesson's read opens it.
  const hold = useReadyHold(readiness.written);
  const opening = useOpenWhenReady(hold.status === "go");
  const holding = hold.status === "hold" || opening.stuck;
  const progress = <WritingProgress holding={holding} kind={kind} run={run} since={since} />;

  useVisibleWait({
    contentKind: "lesson",
    goalId: frame.goalId,
    surface: "lessonWait",
    track: trackEvent,
  });

  const state = waitState({ asked, holding, run });

  if (state === "stopped") {
    return (
      <LessonRouteFrame
        {...frame}
        footer={<RetryBar onRetry={run.retry} />}
        lead={<WaitNote kind={kind} state="stopped" />}
      >
        {alternative && <ReadyLesson alternative={alternative} />}
      </LessonRouteFrame>
    );
  }

  return (
    <WaitScreen deck={warmUp} goalId={frame.goalId} hold={hold} surface="lessonWait">
      <LessonRouteFrame
        {...frame}
        footer={
          <WritingWaitBar
            footer={footer}
            holding={holding}
            kind={kind}
            onStart={opening.stuck ? opening.retry : undefined}
          />
        }
        lead={<WaitNote kind={kind} state={state} />}
      >
        <WaitContent
          progress={progress}
          status={
            run.status === "failed" ? (
              <GenerationFailureNotice failure={run.failure ?? "generation"} retry={run.retry} />
            ) : (
              <LessonWaitStatus holding={holding} kind={kind} run={run} since={since} titled />
            )
          }
        />

        {!holding && alternative && <ReadyLesson alternative={alternative} />}
      </LessonRouteFrame>
    </WaitScreen>
  );
}

function waitState({
  asked,
  holding,
  run,
}: {
  asked: boolean;
  holding: boolean;
  run: GenerationRun;
}): WaitState {
  if (holding) {
    return "ready";
  }

  if (hasStopped(run)) {
    return "stopped";
  }

  return asked ? "gettingReady" : "notReady";
}

function getWaitedLesson({
  request,
  saved,
}: {
  request: LessonRequest;
  saved: SavedLesson;
}): NextStopLesson | null {
  if (request.status === "writing") {
    return "notStarted";
  }

  if (request.status === "failed" || (request.status === "idle" && saved === "failed")) {
    return "failed";
  }

  return request.status === "idle" && saved === "generating" ? "writing" : null;
}

/** The page's two reads can disagree for a moment: the wait's says written while the player's lags. */
function isWritten({ request, saved }: { request: LessonRequest; saved: SavedLesson }): boolean {
  return request.status === "ready" || (request.status === "idle" && saved === "ready");
}

export function LessonWaiting({
  goalId,
  alternative,
  exitHref,
  initialRequest,
  kind,
  lesson,
  saved,
  warmUp,
}: {
  goalId: string | null;
  alternative: ReadyAlternative | null;
  exitHref: string;
  initialRequest: LessonRequest;
  kind: LessonKind;
  lesson: LessonOutline;
  saved: SavedLesson;
  warmUp: WarmUpDeck | null;
}) {
  const router = useRouter();
  const writing = useLessonWriting({ initialRequest, lessonId: lesson.id });
  const { request } = writing;
  const [starting, setStarting] = useState(false);
  const signUpHref = useSignUpHref();
  const frame = { exitHref, goalId, lesson };
  const waited = getWaitedLesson({ request, saved });

  const readiness = useLessonReadiness({
    actions: { readLesson: readLessonReadiness, refresh: () => router.refresh() },
    // A failed ask is the request's own answer: there's no run for readiness to confirm.
    enabled: waited !== null && request.status !== "failed",
    generationId: writing.generationId,
    lesson: waited ?? "ready",
    lessonId: lesson.id,
  });

  const written = isWritten({ request, saved });
  const opening = useOpenWhenReady(written);

  const start = () => {
    setStarting(true);
    void writing.start();
  };

  const unclaimed = waited === "writing" && readiness.lesson === "ready" && !readiness.written;
  const awaited = waited !== null && !unclaimed;

  const showsStart =
    (request.status === "idle" && !awaited && !written) ||
    (starting && request.status === "requesting");

  const footer = showsStart && (
    <StartLessonBar busy={request.status === "requesting"} kind={kind} onStart={start} />
  );

  if (request.status === "requesting" || awaited) {
    return (
      <WritingWait
        alternative={alternative}
        footer={footer}
        frame={frame}
        key={writing.attempt}
        asked={!showsStart}
        kind={kind}
        readiness={readiness}
        warmUp={warmUp}
        writing={writing}
      />
    );
  }

  if (opening.stuck) {
    return <OpenAgain frame={frame} kind={kind} onStart={opening.retry} />;
  }

  return (
    <LessonRouteFrame
      {...frame}
      footer={footer}
      lead={showsStart && <WaitNote kind={kind} state="notReady" />}
    >
      {showsStart && alternative && <ReadyLesson alternative={alternative} />}

      {(request.status === "refused" || request.status === "setAside") && (
        <>
          <LessonNotWrittenNotice
            className="rounded-none bg-transparent p-0"
            linkComponent={Link}
            onRetry={writing.retry}
            reason={request}
            routes={{ signUp: signUpHref, upgrade: "/subscription" }}
          />
          {alternative && <ReadyLesson alternative={alternative} />}
        </>
      )}
    </LessonRouteFrame>
  );
}
