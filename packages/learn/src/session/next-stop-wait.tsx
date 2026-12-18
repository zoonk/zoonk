"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { useState } from "react";
import { type LearnKind } from "../_components/kind-tile";
import {
  type LessonNotWritten,
  LessonNotWrittenNotice,
} from "../_components/lesson-not-written-notice";
import { FollowedRun, type FollowedRunProps } from "../generation/generation-follower";
import { type LessonKind } from "../generation/generation-kinds";
import { type GenerationRun, UNNAMED_RUN, toAwaitedRun } from "../generation/generation-run";
import { GenerationFailureNotice } from "../generation/generation-wait";
import { useReportStopped } from "../generation/use-report-stopped";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { MockWritingProgress } from "../mock/mock-preparing";
import { WaitContent } from "../wait/wait-screen";
import { type NextStopLesson } from "./next-stop-screen";
import { type StopWritingKind, WritingSteps } from "./next-stop-steps";

/** A run is followed inside a render callback, so the report is a component of its own. */
function ReportStopped(props: { onStopped: () => void; run: GenerationRun }) {
  useReportStopped(props);
  return null;
}

/** A written lesson's page no longer names its run, so its held wait keeps the one it followed. */
function useHeldRunId({ generationId, held }: { generationId: string | null; held: boolean }) {
  const [followed, setFollowed] = useState(generationId);

  if (!held && followed !== generationId) {
    setFollowed(generationId);
  }

  return held ? followed : generationId;
}

/** The stop's writing as Up next shows it: its steps on one line, over the wait's quiz when it has one. */
export function Waiting({
  barHasMainAction,
  failed,
  generationId,
  kind,
  lesson,
  onInterrupted,
  onReady,
  onRunStopped,
  readRun,
  start,
  stopKind,
}: {
  barHasMainAction: boolean;
  failed: boolean;
  generationId: string | null;
  kind: LessonKind | StopWritingKind;
  lesson: NextStopLesson;
  onInterrupted: () => void;
  onReady: () => void;
  onRunStopped: () => void;
  readRun?: FollowedRunProps["readGenerationId"];
  start: () => Promise<boolean>;
  stopKind: LearnKind;
}) {
  const held = lesson === "ready";
  const runId = useHeldRunId({ generationId, held });

  if (failed) {
    const failure = (
      <GenerationFailureNotice
        barHasMainAction={barHasMainAction}
        failure="generation"
        retry={() => void start()}
      />
    );

    return <WaitContent progress={failure} status={failure} />;
  }

  const content = (run: GenerationRun) => {
    const shown = toAwaitedRun(run);

    let line;

    if (shown.status === "failed") {
      line = (
        <GenerationFailureNotice
          barHasMainAction={barHasMainAction}
          failure={shown.failure ?? "connection"}
          retry={shown.retry}
        />
      );
    } else if (kind === "mockPaper") {
      line = <MockWritingProgress run={shown} />;
    } else {
      line = <WritingSteps held={held} kind={kind} run={shown} stopKind={stopKind} />;
    }

    return (
      <>
        <ReportStopped onStopped={onRunStopped} run={run} />
        <WaitContent progress={line} status={line} />
      </>
    );
  };

  if (!runId && !readRun) {
    return content(UNNAMED_RUN);
  }

  return (
    <FollowedRun
      generationId={runId}
      key={runId}
      kind={kind}
      onInterrupted={onInterrupted}
      onReady={onReady}
      readGenerationId={readRun}
      restart={async () => ((await start()) ? undefined : null)}
    >
      {content}
    </FollowedRun>
  );
}

export function NotWritten({
  reason,
  start,
}: {
  reason: LessonNotWritten;
  start: () => Promise<boolean>;
}) {
  const routes = useLearnRoutes();

  return (
    <LessonNotWrittenNotice
      linkComponent={LearnLink}
      onRetry={() => void start()}
      reason={reason}
      routes={routes}
    />
  );
}

/**
 * A lesson written while the learner waited is offered, never opened on its own: the learner may be
 * reading, or doing what "While you wait" offered.
 */
export function useWrittenWhileWaiting({
  lesson,
  stopId,
}: {
  lesson: NextStopLesson;
  stopId: number | string;
}): boolean {
  const ready = lesson === "ready";
  const [waitedFor, setWaitedFor] = useState(ready ? null : stopId);

  if (!ready && waitedFor !== stopId) {
    setWaitedFor(stopId);
  }

  return ready && waitedFor === stopId;
}

/**
 * The page reads the goal's first lesson's deck only while it waits, so the screen keeps it: a
 * learner who guessed finishes the card after the lesson is written, as on every wait.
 */
export function useKeptDeck(deck: WarmUpDeck | null): WarmUpDeck | null {
  const [kept, setKept] = useState(deck);

  if (deck && deck.id !== kept?.id) {
    setKept(deck);
  }

  return kept;
}
