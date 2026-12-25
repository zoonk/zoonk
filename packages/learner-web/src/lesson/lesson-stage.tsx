"use client";

import { Stage, StageObject } from "@zoonk/learn/_components/stage";
import { StopTile } from "@zoonk/learn/_components/stop-tile";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { type StopWritingProgress, WritingSteps } from "@zoonk/learn/session/next-stop-steps";
import { StopWords } from "@zoonk/learn/session/next-stop-words";
import { TaskStudyBlockSkipMenu } from "@zoonk/learn/session/study-block-skip-menu";
import { useKindName } from "@zoonk/learn/session/use-kind-name";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** `held`: a limit or a set-aside lesson, whose notice carries its own way on. */
type LessonStageState = "failed" | "held" | "starting" | "unwritten" | "writing" | "written";

export function StartLessonBar({
  busy = false,
  disabled = false,
  onStart,
}: {
  busy?: boolean;
  disabled?: boolean;
  onStart?: () => void;
}) {
  const t = useExtracted();

  return (
    <TaskActionBar>
      <TaskActions>
        <TaskMainButton busy={busy} disabled={disabled} onClick={() => onStart?.()}>
          {t({
            description: "[start-button] Button that starts a learning activity.",
            message: "Start",
          })}
        </TaskMainButton>
      </TaskActions>
    </TaskActionBar>
  );
}

function RetryBar({ onRetry }: { onRetry?: () => void }) {
  const t = useExtracted();

  return (
    <TaskActionBar>
      <TaskActions>
        <TaskMainButton onClick={() => onRetry?.()}>{t("Try again")}</TaskMainButton>
      </TaskActions>
    </TaskActionBar>
  );
}

function StageBar({ onStart, state }: { onStart?: () => void; state: LessonStageState }) {
  if (state === "held") {
    return null;
  }

  return state === "failed" ? (
    <RetryBar onRetry={onStart} />
  ) : (
    <StartLessonBar busy={state === "starting"} disabled={state === "writing"} onStart={onStart} />
  );
}

/**
 * A lesson nobody has written yet, drawn as Up next draws one: the lesson itself and Start, whose
 * press writes it. The wait, a write that failed and a limit are the same screen.
 */
export function LessonStage({
  children,
  exitHref,
  lesson,
  onStart,
  run,
  state,
}: {
  children?: React.ReactNode;
  exitHref: string;
  lesson: { description: string; id: string; title: string };
  onStart?: () => void;
  /** The run a `writing` lesson waits for. */
  run?: GenerationRun;
  state: LessonStageState;
}) {
  const kindName = useKindName();
  const [progress, setProgress] = useState<StopWritingProgress | null>(null);
  const failed = state === "failed";

  return (
    <TaskFrame
      bar={<StageBar onStart={onStart} state={state} />}
      exitHref={exitHref}
      fit="always"
      headerEnd={<TaskStudyBlockSkipMenu />}
    >
      <Stage className="scrollbar-gutter-both" data-slot="lesson-stage" data-state={state}>
        <StageObject>
          <StopTile
            failed={failed}
            kind="lesson"
            label={kindName("lesson")}
            writing={(state === "writing" && progress) || undefined}
          />
        </StageObject>

        <StopWords
          failed={failed}
          isReady={state === "unwritten" || state === "starting" || state === "written"}
          stop={{
            facts: null,
            kind: "lesson",
            lessonId: lesson.id,
            line: lesson.description,
            title: lesson.title,
          }}
          written={state === "written"}
        >
          {state === "writing" && run && <Writing onWriting={setProgress} run={run} />}
          {children}
        </StopWords>
      </Stage>
    </TaskFrame>
  );
}

function Writing({
  onWriting,
  run,
}: {
  onWriting: (writing: StopWritingProgress | null) => void;
  run: GenerationRun;
}) {
  return run.status === "failed" ? (
    <GenerationFailureNotice failure={run.failure ?? "connection"} retry={run.retry} />
  ) : (
    <WritingSteps kind="lesson" onWriting={onWriting} run={run} stopKind="lesson" />
  );
}
