"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDroppedCall } from "./dropped-call";
import { type CallSoFar, type CallSummary, NO_CALL_YET } from "./live-call-so-far";
import { useCallLeave } from "./use-call-leave";
import { type CallAudio } from "./use-call-microphone";
import { useFirstStart } from "./use-connect-call";
import { useLiveCall } from "./use-live-call";

type RunStart = "call" | "intro";

/** `ended`: the server has no such call to save anymore, so trying again can't work. */
export type SaveState = "ended" | "failed" | "saving";

type Run = { attempt: number; earlier: CallSoFar; startWith: RunStart };

/** A call is one run after another: each connects once, and the next continues what it left. */
export function useCallRuns(startWith: RunStart) {
  const [run, setRun] = useState<Run>({ attempt: 0, earlier: NO_CALL_YET, startWith });

  const restart = (next: Omit<Run, "attempt">) =>
    setRun((current) => ({ ...next, attempt: current.attempt + 1 }));

  return { restart, run };
}

/**
 * One run of a call, from its first ring to its save. Give the component that uses it `run.attempt`
 * as its key.
 */
export function useLiveCallRun({
  onRestart,
  save,
  startWith,
  ...input
}: Parameters<typeof useLiveCall>[0] & {
  onRestart: ReturnType<typeof useCallRuns>["restart"];
  /** Sends what was said. `saved` once the screen is about to show the result instead of the call. */
  save: (summary: CallSummary) => Promise<"ended" | "failed" | "saved">;
  startWith: RunStart;
}) {
  const call = useLiveCall(input);
  const [saving, setSaving] = useState<SaveState | null>(null);
  const { finish, start } = call;

  // A dropped call's reconnect may still be reserving: the next run must name its connection. Only
  // the latest restart goes ahead, and none once the call was ended or the screen left.
  const restarts = useRef(0);

  const restart = (next: RunStart) => {
    restarts.current += 1;
    const mine = restarts.current;
    const settled = call.continuing ? call.settle() : Promise.resolve();

    void settled.then(() => {
      if (restarts.current === mine) {
        onRestart({ earlier: call.getCallSoFar(), startWith: next });
      }
    });
  };

  const backToIntro = () => restart("intro");

  const end = () => {
    restarts.current += 1;
    call.end(backToIntro);
  };

  useCallLeave((background) => {
    restarts.current += 1;
    call.leave(background, backToIntro);
  });

  const saveCall = useCallback(async () => {
    setSaving("saving");
    const summary = await finish();
    const outcome = summary ? await save(summary).catch(() => "failed" as const) : "failed";

    if (outcome !== "saved") {
      setSaving(outcome);
    }
  }, [finish, save]);

  const saved = useRef(false);

  useEffect(() => {
    if (call.phase === "ended" && !saved.current) {
      saved.current = true;
      void saveCall();
    }
  }, [call.phase, saveCall]);

  useFirstStart(startWith, start);

  const ended = saving !== null || call.phase === "ended";

  return {
    call,
    dropped: getDroppedCall(call),
    end,
    /** What the call's screen shows once it's over, until its result takes its place. */
    ending:
      ended && saving !== "ended"
        ? { onRetry: () => void saveCall(), state: saving ?? ("saving" as const) }
        : null,
    /** It's waiting for a tap to start: no start yet, or one the microphone stopped. */
    onIntro: call.phase === "idle" && (startWith === "intro" || call.microphoneProblem !== null),
    retry: () => restart("call"),
    saveRefused: saving === "ended",
    start: (audio: CallAudio | null) => void start({ audio }),
  };
}
