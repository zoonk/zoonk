"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link, useRouter } from "@/i18n/navigation";
import { type LessonRequest, useLessonWriting } from "@/lib/lessons/use-lesson-writing";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LessonWaitingResult } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LessonNotWrittenNotice } from "@zoonk/learn/_components/lesson-not-written-notice";
import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { type LessonKind, getGenerationSeconds } from "@zoonk/learn/generation/generation-kinds";
import {
  type GenerationRun,
  UNNAMED_RUN,
  hasStopped,
  toAwaitedRun,
} from "@zoonk/learn/generation/generation-run";
import { GenerationSteps } from "@zoonk/learn/generation/generation-steps";
import { GenerationWait, useGenerationProgress } from "@zoonk/learn/generation/generation-wait";
import { useReportStopped } from "@zoonk/learn/generation/use-report-stopped";
import { useVisibleWait } from "@zoonk/learn/generation/use-visible-wait";
import { getRunStartedAt } from "@zoonk/learn/onboarding/steps/setup-wait";
import { useSampleLessons } from "@zoonk/learn/sample-lessons/sample-lessons";
import { type NextStopLesson } from "@zoonk/learn/session/next-stop-screen";
import { useLessonReadiness } from "@zoonk/learn/session/use-lesson-readiness";
import { WaitLessons } from "@zoonk/learn/wait/wait-lessons";
import { ReadyStrip, StoppedStrip, WaitStrip, useMinutesLeft } from "@zoonk/learn/wait/wait-strip";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ReadyAlternative, ReadyLesson } from "./lesson-ready-alternative";
import { LessonRouteFrame } from "./lesson-route-frame";
import { OpenAgain, RetryBar, StartLessonBar, WaitNote, type WaitState } from "./lesson-wait-note";
import { useOpenWhenReady } from "./use-open-when-ready";

type LessonOutline = { description: string; id: string; title: string };

type SavedLesson = Extract<LessonWaitingResult, { status: "ready" }>["state"]["status"] | null;

type LessonFrame = { goalId: string | null; exitHref: string; lesson: LessonOutline };

/** Waits for Start, unlike any other lesson's wait, so nothing opens over the one the learner is about to pick. */
function FirstLessonWait({
  frame,
  kind,
  onStart,
  ready,
  run,
}: {
  frame: LessonFrame;
  kind: LessonKind;
  onStart: () => void;
  ready: boolean;
  run: GenerationRun;
}) {
  const t = useExtracted();
  const since = useMountTime().getTime();
  const value = useGenerationProgress({ kind, run, since });
  const seconds = getGenerationSeconds(kind);
  const endsAt = (getRunStartedAt(run) ?? since) + seconds * MS_PER_SECOND;
  const minutes = useMinutesLeft({ endsAt, seconds, value });
  const pressGuard = usePressGuard(String(ready), { arrives: true });

  const strip =
    run.status === "failed" ? (
      <StoppedStrip failure={run.failure ?? "generation"} retry={run.retry} />
    ) : (
      <WaitStrip
        label={t("Writing lesson 1")}
        minutes={minutes}
        steps={<GenerationSteps kind={kind} run={run} />}
        value={value}
      />
    );

  return (
    <LessonRouteFrame
      {...frame}
      footer={
        ready && (
          <div className="contents" {...pressGuard}>
            <StartLessonBar busy={false} kind={kind} onStart={onStart} ready />
          </div>
        )
      }
      lead={
        <WaitLessons strip={ready ? <ReadyStrip arrives title={frame.lesson.title} /> : strip}>
          {null}
        </WaitLessons>
      }
    >
      {null}
    </LessonRouteFrame>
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
  writing,
}: {
  alternative: ReadyAlternative | null;
  asked: boolean;
  footer?: React.ReactNode;
  frame: LessonFrame;
  kind: LessonKind;
  readiness: Readiness;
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

  const offersLessons = useSampleLessons().length > 0;
  const [started, setStarted] = useState(false);
  // A run's own "done" is a claim (an old run replays to its end): only the lesson's read opens it.
  const opening = useOpenWhenReady(readiness.written && (!offersLessons || started));

  useVisibleWait({
    contentKind: "lesson",
    enabled: !readiness.written,
    goalId: frame.goalId,
    surface: "lessonWait",
    track: trackEvent,
  });

  if (offersLessons && asked) {
    return (
      <FirstLessonWait
        frame={frame}
        kind={kind}
        onStart={opening.stuck ? opening.retry : () => setStarted(true)}
        ready={readiness.written}
        run={run}
      />
    );
  }

  if (opening.stuck) {
    return <OpenAgain frame={frame} kind={kind} onStart={opening.retry} />;
  }

  const state = waitState({ asked, run });

  return (
    <LessonRouteFrame
      {...frame}
      footer={state === "stopped" ? <RetryBar onRetry={run.retry} /> : footer}
      lead={<WaitNote kind={kind} state={state} />}
    >
      {state !== "stopped" && <GenerationWait kind={kind} run={run} since={since} />}
      {alternative && <ReadyLesson alternative={alternative} />}
    </LessonRouteFrame>
  );
}

function waitState({ asked, run }: { asked: boolean; run: GenerationRun }): WaitState {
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
}: {
  goalId: string | null;
  alternative: ReadyAlternative | null;
  exitHref: string;
  initialRequest: LessonRequest;
  kind: LessonKind;
  lesson: LessonOutline;
  saved: SavedLesson;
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
