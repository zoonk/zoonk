"use client";

import {
  type LanguageConversationCompletionInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { type CallSoFar, newCallSoFar } from "./live-call-so-far";
import { useCallLeave } from "./use-call-leave";
import { type CallAudio, type TappedCallAudio } from "./use-call-microphone";
import { useFirstStart } from "./use-connect-call";
import { type LiveCallActions, useLiveCall } from "./use-live-call";

type RunStart = "call" | "intro";

export type CallRun = { attempt: number; earlier: CallSoFar; startWith: RunStart };

type NextRun = Omit<CallRun, "attempt">;

/** Which try of a call is on screen. Each draws its own run, keyed by `attempt`. */
export function useCallRuns({
  conversation,
  startWith,
}: {
  conversation: LanguageConversationView;
  startWith: RunStart;
}) {
  const [run, setRun] = useState<CallRun>(() => ({
    attempt: 0,
    earlier: newCallSoFar(conversation),
    startWith,
  }));

  return {
    onRestart: (next: NextRun) => setRun((current) => ({ ...next, attempt: current.attempt + 1 })),
    run,
  };
}

/**
 * One try of a live call, from its intro to its end. `onEnded` gets what was said once the call is
 * over, or null when no connection of it ever went live.
 */
export function useCallRun({
  actions,
  callAudio,
  conversation,
  onEnded,
  onRestart,
  run: { earlier, startWith },
}: {
  actions: LiveCallActions;
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  onEnded: (summary: Omit<LanguageConversationCompletionInput, "timeZone"> | null) => void;
  onRestart: (next: NextRun) => void;
  run: CallRun;
}) {
  const call = useLiveCall({ actions, conversation, earlier, tappedAudio: callAudio });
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

  const save = useCallback(async () => onEnded(await finish()), [finish, onEnded]);
  const saved = useRef(false);

  useEffect(() => {
    if (call.phase === "ended" && !saved.current) {
      saved.current = true;
      void save();
    }
  }, [call.phase, save]);

  useFirstStart(startWith, start);

  return {
    call,
    end,
    onRetry: () => restart("call"),
    onStart: (audio: CallAudio | null) => void start({ audio }),
    save,
  };
}
