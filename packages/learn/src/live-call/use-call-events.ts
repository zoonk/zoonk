"use client";

import { type RefObject, useCallback } from "react";
import { type CallLength } from "./live-call-clock";
import { type CallEndingEvent } from "./live-call-ending-event";
import { type LiveCallSession } from "./live-call-session";
import { type TranscriptTurn, addWords } from "./live-call-transcript";
import { type LiveCallEvent } from "./live-call-wire";
import { type LiveCallPhase } from "./use-call-controls";

export function useCallEvents({
  begin,
  dispatch,
  hangUp,
  onCharacterWords,
  onLearnerWords,
  onLine,
  onTurnEnded,
  phaseRef,
  sendWaitingReplies,
  sessionRef,
  setPhase,
  turnsRef,
  updateTurns,
}: {
  begin: (session: LiveCallSession, length: CallLength) => void;
  dispatch: (event: CallEndingEvent) => void;
  hangUp: () => void;
  onCharacterWords: (at: number) => void;
  onLearnerWords: () => void;
  /** One line, or one answer, of a call whose product hears each as it's said. */
  onLine: (said: Extract<LiveCallEvent, { type: "answered" | "lineOver" }>) => void;
  onTurnEnded: () => void;
  phaseRef: RefObject<LiveCallPhase>;
  sendWaitingReplies: (session: LiveCallSession, length: CallLength) => void;
  sessionRef: RefObject<LiveCallSession | null>;
  setPhase: (phase: LiveCallPhase) => void;
  turnsRef: RefObject<TranscriptTurn[]>;
  updateTurns: (next: TranscriptTurn[]) => void;
}) {
  return useCallback(
    (created: LiveCallSession, event: LiveCallEvent, length: CallLength) => {
      const phase = phaseRef.current;
      const at = Date.now();

      if (sessionRef.current !== created) {
        return;
      }

      if (event.type === "connected" && phase === "connecting") {
        setPhase("live");
        begin(created, length);
        sendWaitingReplies(created, length);
        return;
      }

      if (phase !== "live") {
        return;
      }

      if (event.type === "turnStarted") {
        dispatch({ at, type: "turnStarted" });
      }

      if (event.type === "words") {
        updateTurns(addWords(turnsRef.current, event));

        if (event.speaker === "learner") {
          onLearnerWords();
          dispatch({ at, type: "learnerHeard" });
        } else {
          onCharacterWords(at);
          dispatch({ at, type: "characterSpoke" });
        }
      }

      if (event.type === "turnEnded") {
        dispatch({ at, type: "turnEnded" });
        onTurnEnded();
      }

      if (event.type === "answered" || event.type === "lineOver") {
        onLine(event);
      }

      if (event.type === "closed") {
        hangUp();
      }
    },
    [
      begin,
      dispatch,
      hangUp,
      onCharacterWords,
      onLearnerWords,
      onLine,
      onTurnEnded,
      phaseRef,
      sendWaitingReplies,
      sessionRef,
      setPhase,
      turnsRef,
      updateTurns,
    ],
  );
}
