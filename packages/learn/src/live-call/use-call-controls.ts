"use client";

import { type LiveCallScript } from "@zoonk/core/live-calls/live-call-script-contract";
import { type RefObject, useCallback, useMemo, useRef, useState } from "react";
import { toTypedReplyCue } from "./live-call-script";
import { type LiveCallSession } from "./live-call-session";
import { type CallSoFar, toCallSummary } from "./live-call-so-far";
import { type TranscriptTurn, addTypedReply, toConversationTurns } from "./live-call-transcript";

export type LiveCallPhase = "connecting" | "ended" | "failed" | "idle" | "live";

export function useCallPhase() {
  const [current, setCurrent] = useState<LiveCallPhase>("idle");
  const phaseRef = useRef<LiveCallPhase>("idle");

  const setPhase = useCallback((next: LiveCallPhase) => {
    phaseRef.current = next;
    setCurrent(next);
  }, []);

  return { phase: current, phaseRef, setPhase };
}

export function useCallTranscript(earlier: TranscriptTurn[]) {
  const [turns, setTurns] = useState(earlier);
  const turnsRef = useRef(earlier);
  const getTurns = useCallback(() => toConversationTurns(turnsRef.current), []);
  const savedTurns = useMemo(() => toConversationTurns(turns), [turns]);

  const updateTurns = useCallback((next: TranscriptTurn[]) => {
    turnsRef.current = next;
    setTurns(next);
  }, []);

  return { getTurns, savedTurns, turnsRef, updateTurns };
}

/** Replies typed while the call rings go out once it's live. */
export function useTypedReplies({
  isConnecting,
  onSent,
  script,
  session,
  turnsRef,
  updateTurns,
}: {
  isConnecting: boolean;
  onSent: (text: string) => void;
  script: LiveCallScript | null;
  session: LiveCallSession | null;
  turnsRef: RefObject<TranscriptTurn[]>;
  updateTurns: (next: TranscriptTurn[]) => void;
}) {
  const waiting = useRef<string[]>([]);

  const sendWaitingReplies = useCallback(
    (live: LiveCallSession, length: { script: LiveCallScript }) => {
      for (const text of waiting.current) {
        live.reply(toTypedReplyCue(length.script, text), text);
      }

      waiting.current = [];
    },
    [],
  );

  const sendText = useCallback(
    (text: string) => {
      if (!(script && session) && !isConnecting) {
        return;
      }

      updateTurns(addTypedReply(turnsRef.current, text));
      // First, so a reply too late for another question goes with the note that says so.
      onSent(text);

      if (script && session) {
        session.reply(toTypedReplyCue(script, text), text);
      } else {
        waiting.current = [...waiting.current, text];
      }
    },
    [isConnecting, onSent, script, session, turnsRef, updateTurns],
  );

  return { sendText, sendWaitingReplies };
}

export function useCallMute(liveSession: LiveCallSession | null) {
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  const toggleMute = useCallback(() => {
    if (!liveSession) {
      return;
    }

    mutedRef.current = !mutedRef.current;
    liveSession.setMuted(mutedRef.current);
    setMuted(mutedRef.current);
  }, [liveSession]);

  return { muted, mutedRef, toggleMute };
}

export function useCallFinish({
  getCallSoFar,
  release,
  settle,
}: {
  getCallSoFar: () => CallSoFar;
  release: () => Promise<void>;
  settle: () => Promise<unknown>;
}) {
  return useCallback(async () => {
    await settle();
    await release();
    return toCallSummary(getCallSoFar());
  }, [getCallSoFar, release, settle]);
}
