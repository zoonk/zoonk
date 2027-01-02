"use client";

import { type ConversationTurn } from "@zoonk/core/live-calls/conversation-turn-contract";
import { type LiveCallSetup } from "@zoonk/core/live-calls/live-call-setup-contract";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { type CallLimit } from "../_components/help-limit-notice";
import { type MicrophoneProblem } from "../speech/use-voice-recorder";
import { type CallLength } from "./live-call-clock";
import { type LiveCallError, openCall, toConnectionError } from "./live-call-lifecycle";
import { type LiveCallSession } from "./live-call-session";
import { type LiveCallEvent } from "./live-call-wire";
import { type SpeechSample } from "./speech-activity";
import { type useCallConnection } from "./use-call-connection";
import { type LiveCallPhase } from "./use-call-controls";
import { type CallAudio, type TappedCallAudio } from "./use-call-microphone";

type Connection = ReturnType<typeof useCallConnection>;

/**
 * `cancelStart` drops a start still on its way, whatever it was waiting for. `prepare` turns the
 * server's answer into the call's length and the turns its offer carries.
 */
export function useConnectCall({
  fail,
  handleEvent,
  hear,
  hearsLines,
  keepAudio,
  keepSession,
  onMicrophoneProblem,
  onReserved,
  phaseRef,
  prepare,
  reserve,
  setPhase,
  stopEnding,
  tappedAudio,
}: {
  fail: (error: LiveCallError, limit?: CallLimit | null) => void;
  handleEvent: (session: LiveCallSession, event: LiveCallEvent, length: CallLength) => void;
  hear: (sample: SpeechSample) => void;
  hearsLines: boolean;
  keepAudio: (audio: CallAudio) => boolean;
  keepSession: (session: LiveCallSession) => void;
  onMicrophoneProblem: (problem: MicrophoneProblem) => void;
  onReserved: (talkSeconds: number) => void;
  phaseRef: RefObject<LiveCallPhase>;
  prepare: (
    setup: LiveCallSetup,
    answeredAt: number,
  ) => { length: CallLength; turns: ConversationTurn[] };
  reserve: Connection["reserve"];
  setPhase: (phase: LiveCallPhase) => void;
  stopEnding: () => void;
  tappedAudio?: TappedCallAudio;
}) {
  const attempt = useRef(0);

  const start = useCallback(
    async ({ audio = null }: { audio?: CallAudio | null }) => {
      const mine = attempt.current + 1;
      attempt.current = mine;
      const isCurrent = () => attempt.current === mine;

      setPhase("connecting");

      const opened = await openCall({ audio: audio ?? tappedAudio?.take(), isCurrent, keepAudio });

      if (!opened) {
        return;
      }

      if (typeof opened === "string") {
        setPhase("idle");
        onMicrophoneProblem(opened);
        return;
      }

      if (!opened.live) {
        fail("connect");
        return;
      }

      opened.audio.hear(hear);
      const answer = await reserve({ isCurrent });

      if (!answer || !isCurrent()) {
        return;
      }

      if (answer.status !== "ready") {
        fail(toConnectionError(answer.status), "limit" in answer ? answer.limit : null);
        return;
      }

      const { setup } = answer;
      onReserved(setup.talkSeconds);
      const { length, turns } = prepare(setup, Date.now());

      const onLost = () => {
        stopEnding();
        fail(phaseRef.current === "live" ? "dropped" : "connect");
      };

      try {
        const created: LiveCallSession = opened.live.createLiveCallSession({
          hearsLines,
          onEvent: (event) => handleEvent(created, event, length),
          onLost,
          sessionUrl: setup.sessionUrl,
          turns,
        });

        keepSession(created);
        void created.connect(opened.audio.stream);
      } catch {
        // A browser with calls turned off throws on the connection itself.
        onLost();
      }
    },
    [
      fail,
      handleEvent,
      hear,
      hearsLines,
      keepAudio,
      keepSession,
      onMicrophoneProblem,
      onReserved,
      phaseRef,
      prepare,
      reserve,
      setPhase,
      stopEnding,
      tappedAudio,
    ],
  );

  const cancelStart = useCallback(() => {
    attempt.current += 1;
  }, []);

  return { cancelStart, start };
}

export function useFirstStart(
  startWith: "intro" | "call",
  start: ReturnType<typeof useConnectCall>["start"],
) {
  // The start waits a microtask the cleanup cancels, so Strict Mode's replayed effect starts the
  // call only once.
  const autoStarted = useRef(false);

  useEffect(() => {
    if (startWith === "intro" || autoStarted.current) {
      return;
    }

    const replaced = new AbortController();

    queueMicrotask(() => {
      if (replaced.signal.aborted || autoStarted.current) {
        return;
      }

      autoStarted.current = true;
      void start({});
    });

    return () => replaced.abort();
  }, [start, startWith]);
}
