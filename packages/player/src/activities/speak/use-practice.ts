"use client";
import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { fromServerCheck } from "../../lesson/_utils/lesson-results";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type PlayableLibraryLesson } from "../../lesson/lesson-player-types";
import { useHintOffer } from "../_sandbox/use-hint-offer";
import { type Speak, type Status, type Take } from "./speak-panes";

export type Props = { stepId: string; content: Speak; reopened?: string; dismiss?: () => void };

export function useDeferredPractice(lesson: PlayableLibraryLesson) {
  const [reviewed, setReviewed] = useState(false);

  return useMemo(() => {
    const open = lesson.deferredPractice;

    if (reviewed || !open) {
      return;
    }

    const stepIndex = lesson.steps.findIndex((item) => item.id === open.stepId);
    const step = lesson.steps[stepIndex];

    if (
      step?.kind === "activity" &&
      (step.content.template === "speak" || step.content.template === "sketch")
    ) {
      return { dismiss: () => setReviewed(true), runId: open.runId, step, stepIndex };
    }
  }, [lesson, reviewed]);
}

/** The run the take goes to. Before one starts, "Try again" sends the lesson's start again. */
function usePracticeRun(reopened?: string) {
  const { run } = useLessonPlayer().state;
  const runId = reopened ?? (run.status === "started" ? run.runId : null);
  return { runId, startFailed: !runId && run.status === "failed" };
}

export function usePractice({ stepId, reopened }: Props) {
  const { adapters, practiceTakes } = useLessonPlayerConfig();
  const { state, screen, actions } = useLessonPlayer();
  const [status, setStatus] = useState<Status>("preparing");
  const [take, setTake] = useState<Take | undefined>(() => practiceTakes?.get(stepId));
  const [retry, setRetry] = useState(false);
  const [opened, setOpened] = useState(false);
  const [returned, setReturned] = useState<LessonStepCheckResult>();
  const [hint, setHint] = useState(0);
  const previous = reopened ? returned : state.results[stepId];
  const result = retry ? undefined : previous;
  const { runId, startFailed } = usePracticeRun(reopened);
  const returning = Boolean(reopened && !opened);

  function settleAdmission(
    admission: NonNullable<LessonStepCheckResult["practiceStatus"]>,
    submitted: boolean,
  ) {
    setStatus(admission);

    if (admission === "deferred" && !submitted && !reopened) {
      if (retry) {
        setRetry(false);
      } else {
        actions.skipSteps([stepId]);
      }
    }
  }

  async function send(
    practiceAction: "prepare" | "record" | "defer",
    clip?: Take,
    signal?: AbortSignal,
  ) {
    if (!runId) {
      if (practiceAction === "defer") {
        actions.deferPractice?.(stepId);
      } else {
        actions.retryStart();
      }

      return;
    }

    const outcome = await adapters
      .checkStep({
        answer: { answer: { kind: "assignment", pairs: {} }, kind: "activity" },
        attemptId: clip?.id ?? crypto.randomUUID(),
        durationMs: clip?.durationMs ?? 0,
        practiceAction,
        recording: clip ? new Uint8Array(await clip.audio.arrayBuffer()).toBase64() : undefined,
        retryRound: retry ? 0 : undefined,
        runId,
        stepId,
        usedHelp: hint > 0,
      })
      .catch(() => null);

    if (signal?.aborted) {
      return;
    }

    if (outcome?.status !== "checked") {
      setStatus("failed");
      return;
    }

    const checked = outcome.result;

    if (checked.practiceStatus) {
      settleAdmission(checked.practiceStatus, Boolean(clip));
      return;
    }

    if (clip) {
      practiceTakes?.set(stepId, clip);
    }

    if (reopened) {
      setReturned(checked);
    } else {
      actions.acceptRecording?.(
        stepId,
        fromServerCheck({ answerText: null, result: checked }),
        retry,
      );
    }

    setRetry(false);
    setStatus("ready");
  }

  const prepare = useEffectEvent(async (started: boolean, signal: AbortSignal) => {
    if (!started) {
      actions.retryStart();
      return;
    }

    await send("prepare", undefined, signal);
  });

  const needsAdmission = !result;

  useEffect(() => {
    const controller = new AbortController();

    if (needsAdmission) {
      // oxlint-disable-next-line react/set-state-in-effect -- Admission updates the view only after the server responds.
      void prepare(Boolean(runId), controller.signal);
    }

    return () => controller.abort();
  }, [runId, needsAdmission]);

  const recorder = useVoiceRecorder({
    onRecorded: (recording) => {
      const clip = { ...recording, id: crypto.randomUUID() };
      setStatus("sending");
      setTake(clip);
      void send("record", clip);
    },
  });

  const live = recorder.status === "recording";

  const failed = startFailed || status === "failed";

  const busy =
    !result &&
    !failed &&
    (status === "preparing" || status === "sending" || recorder.status === "acquiring");

  const unavailable = status === "deferred";
  const silence = status === "noSpeech";

  const canDefer = !busy && !result && !live && !returning && !unavailable;

  const { offered } = useHintOffer({ enabled: canDefer, isRunning: false });

  return {
    actions,
    busy,
    canDefer,
    failed,
    hint: Math.max(hint, offered ? 1 : 0),
    /** They stopped before saying anything, or nothing was heard: help shows only then. */
    isStuck: canDefer && (offered || silence || hint > 0),
    live,
    recorder,
    result,
    retry,
    returning,
    screen,
    send,
    setHint,
    setOpened,
    setRetry,
    setStatus,
    setTake,
    silence,
    status,
    take: result ? practiceTakes?.get(stepId) : take,
    unavailable,
  };
}
