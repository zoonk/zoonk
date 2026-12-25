"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { type LessonWaitingResult } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { LessonNotWrittenNotice } from "@zoonk/learn/_components/lesson-not-written-notice";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import {
  type GenerationRun,
  UNNAMED_RUN,
  hasStopped,
  toAwaitedRun,
} from "@zoonk/learn/generation/generation-run";
import { GenerationSteps } from "@zoonk/learn/generation/generation-steps";
import { GenerationWait } from "@zoonk/learn/generation/generation-wait";
import { useReportStopped } from "@zoonk/learn/generation/use-report-stopped";
import { useVisibleWait } from "@zoonk/learn/generation/use-visible-wait";
import { useReadyLessons } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { PlayLessonNowButton } from "@zoonk/learn/ready-lessons/ready-lessons-sheet";
import { type NextStopLesson } from "@zoonk/learn/session/next-stop-screen";
import { useLessonReadiness } from "@zoonk/learn/session/use-lesson-readiness";
import {
  LessonOneReadyStatus,
  ReadyStrip,
  StoppedStrip,
  WaitStrip,
  useRunWait,
} from "@zoonk/learn/wait/wait-strip";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { useExtracted } from "next-intl";
import { type ComponentProps, useLayoutEffect, useReducer, useState } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { Link, useRouter } from "../i18n/navigation";
import { takeLessonWritingHandoff } from "../lib/lessons/lesson-writing-handoff";
import { type LessonRequest, useLessonWriting } from "../lib/lessons/use-lesson-writing";
import { readLessonReadiness } from "../lib/session/read-lesson-readiness";
import { useWorkflowRun } from "../lib/workflow/use-workflow-run";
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
  onStart,
  ready,
  run,
}: {
  frame: LessonFrame;
  onStart: () => void;
  ready: boolean;
  run: GenerationRun;
}) {
  const t = useExtracted();
  const { minutes, value } = useRunWait({ kind: "lesson", run });
  const pressGuard = usePressGuard(String(ready), { arrives: true });

  const strip =
    run.status === "failed" ? (
      <StoppedStrip failure={run.failure ?? "generation"} retry={run.retry} />
    ) : (
      <WaitStrip
        label={t("Writing lesson 1")}
        minutes={minutes}
        steps={<GenerationSteps kind="lesson" run={run} />}
        value={value}
      />
    );

  return (
    <LessonRouteFrame
      {...frame}
      footer={
        <div className="contents" {...pressGuard}>
          {ready ? (
            <StartLessonBar busy={false} onStart={onStart} ready />
          ) : (
            <TaskActionBar>
              <TaskActions>
                <PlayLessonNowButton />
              </TaskActions>
            </TaskActionBar>
          )}
        </div>
      }
      lead={
        <>
          <LessonOneReadyStatus ready={ready} />
          {ready ? <ReadyStrip arrives title={frame.lesson.title} /> : strip}
        </>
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
  readiness,
  writing,
}: {
  alternative: ReadyAlternative | null;
  asked: boolean;
  footer?: React.ReactNode;
  frame: LessonFrame;
  readiness: Readiness;
  writing: ReturnType<typeof useLessonWriting>;
}) {
  const since = useMountTime().getTime();

  const followed = useWorkflowRun({
    generationId: readiness.generationId,
    kind: "lesson",
    onInterrupted: readiness.check,
    onReady: readiness.check,
    restart: writing.restart,
  });

  useReportStopped({ onStopped: readiness.check, run: followed });

  const run: GenerationRun =
    readiness.lesson === "failed"
      ? { failure: "generation", retry: writing.retry, status: "failed", steps: {} }
      : toAwaitedRun(readiness.generationId || readiness.written ? followed : UNNAMED_RUN);

  const offersLessons = useReadyLessons() !== null;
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
        onStart={opening.stuck ? opening.retry : () => setStarted(true)}
        ready={readiness.written}
        run={run}
      />
    );
  }

  if (opening.stuck) {
    return <OpenAgain frame={frame} onStart={opening.retry} />;
  }

  const state = waitState({ asked, run });

  return (
    <LessonRouteFrame
      {...frame}
      footer={state === "stopped" ? <RetryBar onRetry={run.retry} /> : footer}
      lead={<WaitNote state={state} />}
    >
      {state !== "stopped" && <GenerationWait kind="lesson" run={run} since={since} />}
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

  if (request.status !== "idle") {
    return null;
  }

  // The row trails a tap by a moment, such as one made here before a reload or on another device.
  if (saved === "notStarted") {
    return "unwritten";
  }

  return saved === "generating" ? "writing" : null;
}

/** The page's two reads can disagree for a moment: the wait's says written while the player's lags. */
function isWritten({ request, saved }: { request: LessonRequest; saved: SavedLesson }): boolean {
  return request.status === "ready" || (request.status === "idle" && saved === "ready");
}

function LessonWait({
  goalId,
  alternative,
  exitHref,
  initialRequest,
  lesson,
  saved,
}: {
  goalId: string | null;
  alternative: ReadyAlternative | null;
  exitHref: string;
  initialRequest: LessonRequest;
  lesson: LessonOutline;
  saved: SavedLesson;
}) {
  const router = useRouter();
  const writing = useLessonWriting({ initialRequest, lessonId: lesson.id });
  const { request } = writing;
  const [starting, setStarting] = useState(false);
  const { upgradeHref } = useLearnerSite();
  const signUpHref = useSignUpHref();
  const frame = { exitHref, goalId, lesson };
  const waited = getWaitedLesson({ request, saved });

  const readiness = useLessonReadiness({
    actions: { readLesson: readLessonReadiness, refresh: () => router.refresh() },
    attempt: writing.attempt,
    // A failed ask is the request's own answer: there's no run for readiness to confirm.
    enabled: waited !== null && request.status !== "failed",
    generationId: writing.generationId,
    lesson: waited ?? "ready",
    lessonId: lesson.id,
  });

  const written = isWritten({ request, saved });
  const opening = useOpenWhenReady(written);

  // Over once answered, so a later Try again goes straight to the wait.
  const start = async () => {
    setStarting(true);
    await writing.start();
    setStarting(false);
  };

  const awaited = waited !== null && readiness.lesson !== "unwritten";

  const showsStart =
    (request.status === "idle" && !awaited && !written) ||
    (starting && request.status === "requesting");

  const footer = showsStart && (
    <StartLessonBar busy={request.status === "requesting"} onStart={() => void start()} />
  );

  if (request.status === "requesting" || awaited) {
    return (
      <WritingWait
        alternative={alternative}
        footer={footer}
        frame={frame}
        key={writing.attempt}
        asked={!showsStart}
        readiness={readiness}
        writing={writing}
      />
    );
  }

  if (opening.stuck) {
    return <OpenAgain frame={frame} onStart={opening.retry} />;
  }

  return (
    <LessonRouteFrame {...frame} footer={footer} lead={showsStart && <WaitNote state="notReady" />}>
      {showsStart && alternative && <ReadyLesson alternative={alternative} />}

      {(request.status === "refused" || request.status === "setAside") && (
        <>
          <LessonNotWrittenNotice
            className="rounded-none bg-transparent p-0"
            linkComponent={Link}
            onRetry={writing.retry}
            reason={request}
            routes={{ signUp: signUpHref, upgrade: upgradeHref }}
          />
          {alternative && <ReadyLesson alternative={alternative} />}
        </>
      )}
    </LessonRouteFrame>
  );
}

/**
 * Each tap's answer starts the wait over, also on a page Next.js kept, whose state and unanswered
 * requests are an earlier visit's. A set-aside lesson is never written again, whatever a tap was told.
 */
export function LessonWaiting({
  setAside,
  ...props
}: Omit<ComponentProps<typeof LessonWait>, "initialRequest"> & { setAside: boolean }) {
  const [tap, startOver] = useReducer(
    (last: { count: number; request: LessonRequest }, request: LessonRequest) => ({
      count: last.count + 1,
      request,
    }),
    { count: 0, request: { status: "idle" } },
  );

  const lessonId = props.lesson.id;

  // Before the first paint, so the wait is the first thing a tap opens on.
  useLayoutEffect(() => {
    const answer = takeLessonWritingHandoff(lessonId);

    if (answer) {
      startOver(answer);
    }
  }, [lessonId]);

  return (
    <LessonWait
      {...props}
      initialRequest={setAside ? { status: "setAside" } : tap.request}
      key={setAside ? "setAside" : tap.count}
    />
  );
}
