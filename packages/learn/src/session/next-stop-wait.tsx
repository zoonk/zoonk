"use client";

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
import { PlayLessonNowButton } from "../ready-lessons/ready-lessons-sheet";
import { type NextStopLesson } from "./next-stop-screen";
import { type StopWritingKind, WritingSteps } from "./next-stop-steps";

/** A run is followed inside a render callback, so the report is a component of its own. */
function ReportStopped(props: { onStopped: () => void; run: GenerationRun }) {
  useReportStopped(props);
  return null;
}

export function Waiting({
  barHasMainAction,
  failed,
  generationId,
  kind,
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
  onInterrupted: () => void;
  onReady: () => void;
  onRunStopped: () => void;
  readRun?: FollowedRunProps["readGenerationId"];
  start: () => Promise<boolean>;
  stopKind: LearnKind;
}) {
  if (failed) {
    return (
      <GenerationFailureNotice
        barHasMainAction={barHasMainAction}
        failure="generation"
        retry={() => void start()}
      />
    );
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
      line = <WritingSteps kind={kind} run={shown} stopKind={stopKind} />;
    }

    return (
      <>
        <ReportStopped onStopped={onRunStopped} run={run} />
        {line}
        <PlayLessonNowButton className="mt-6 lg:self-start" />
      </>
    );
  };

  if (!generationId && !readRun) {
    return content(UNNAMED_RUN);
  }

  return (
    <FollowedRun
      generationId={generationId}
      key={generationId}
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
