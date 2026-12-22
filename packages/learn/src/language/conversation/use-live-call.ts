"use client";

import {
  type LanguageConversationObjectiveCheck,
  type LanguageConversationObjectiveCheckInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { type RefObject, useCallback, useRef, useState } from "react";
import { type CallLimit } from "../../_components/help-limit-notice";
import { type MicrophoneProblem } from "../../speech/use-voice-recorder";
import { type CallLength } from "./live-call-clock";
import { type CallEndingEvent } from "./live-call-ending-event";
import {
  type LiveCallError,
  useCallLifecycle,
  useCallProblem,
  useCallRelease,
  useCallSession,
} from "./live-call-lifecycle";
import { type ReplyGapEvent } from "./live-call-report";
import { type LiveCallSession } from "./live-call-session";
import { type CallSoFar } from "./live-call-so-far";
import { type SpeechSample } from "./speech-activity";
import { NO_SPOKEN_TIME, countHeardWords, hearSample } from "./spoken-time";
import { type CallConnectionActions, useCallConnection } from "./use-call-connection";
import { useCallFinish, useCallMute, useCallPhase, useTypedReplies } from "./use-call-controls";
import { useCallEnding } from "./use-call-ending";
import { useCallEvents } from "./use-call-events";
import { type TappedCallAudio, useCallMicrophone } from "./use-call-microphone";
import { type CallEndReason, type CallReport, useCallReport } from "./use-call-report";
import { useCallSoFar } from "./use-call-so-far";
import { useConnectCall } from "./use-connect-call";
import { useCallObjectives } from "./use-objective-checks";

export type LiveCallActions = CallConnectionActions & {
  /** Null when the check didn't run. */
  checkObjectives: (
    input: LanguageConversationObjectiveCheckInput,
  ) => Promise<LanguageConversationObjectiveCheck | null>;
};

function useLearnerInput({
  dispatch,
  mutedRef,
  onLearnerWords,
  record,
}: {
  dispatch: (event: CallEndingEvent) => void;
  mutedRef: RefObject<boolean>;
  onLearnerWords: () => void;
  record: (event: ReplyGapEvent) => void;
}) {
  const spoken = useRef(NO_SPOKEN_TIME);

  const hear = useCallback(
    (sample: SpeechSample) => {
      const { at } = sample;
      const speaking = sample.speaking && !mutedRef.current;
      const voiced = sample.voiced && !mutedRef.current;
      spoken.current = hearSample(spoken.current, { at, speaking, voiced });
      dispatch({ at, speaking, type: "speech" });

      if (voiced) {
        record({ at, type: "voice" });
      }
    },
    [dispatch, mutedRef, record],
  );

  const onWords = useCallback(() => {
    spoken.current = countHeardWords(spoken.current);
    onLearnerWords();
  }, [onLearnerWords]);

  const onSent = useCallback(() => {
    onLearnerWords();
    record({ type: "cue" });
    dispatch({ at: Date.now(), type: "sent" });
  }, [dispatch, onLearnerWords, record]);

  const onTyping = useCallback(() => dispatch({ at: Date.now(), type: "typing" }), [dispatch]);
  const getSpokenMs = useCallback(() => spoken.current.spokenMs, []);

  /** What the microphone heard while the call rang wasn't said on it. */
  const onLive = useCallback(() => {
    spoken.current = NO_SPOKEN_TIME;
  }, []);

  return { getSpokenMs, hear, onLive, onSent, onTyping, onWords };
}

function useLiveCallEvents({
  begin,
  onLive,
  onTurnEnded,
  report,
  ...events
}: { onLive: () => void; onTurnEnded: () => Promise<void>; report: CallReport } & Omit<
  Parameters<typeof useCallEvents>[0],
  "onCharacterWords" | "onTurnEnded"
>) {
  return useCallEvents({
    ...events,
    begin: useCallback(
      (created: LiveCallSession, length: CallLength) => {
        report.live();
        onLive();
        begin(created, length);
      },
      [begin, onLive, report],
    ),
    onCharacterWords: useCallback(
      (at: number) => report.record({ at, type: "character" }),
      [report],
    ),
    onTurnEnded: useCallback(() => void onTurnEnded(), [onTurnEnded]),
  });
}

/**
 * `earlier` is the call so far, which this connection continues or, when the server says it opens
 * a new call, drops.
 */
export function useLiveCall({
  actions,
  conversation,
  earlier,
  tappedAudio,
}: {
  actions: LiveCallActions;
  conversation: LanguageConversationView;
  earlier: CallSoFar;
  tappedAudio?: TappedCallAudio;
}) {
  const connection = useCallConnection(actions);
  const soFar = useCallSoFar({ connection, earlier, minutes: conversation.minutes });
  const { carry, getConnectionTurns, getTurns, turnsRef, updateTurns } = soFar;
  const { keepSession, session, sessionRef } = useCallSession();
  const { phase, phaseRef, setPhase } = useCallPhase();
  const microphone = useCallMicrophone();
  const report = useCallReport({ getConnectionTurns, kind: conversation.kind });

  const { endAs, release } = useCallRelease({
    endConnection: connection.end,
    report,
    sessionRef,
    setPhase,
    stopAudio: microphone.stop,
  });

  const ending = useCallEnding({
    examCues: conversation.examTask?.cues,
    examCuesSent: soFar.examCuesSent,
    onCue: useCallback(() => report.record({ type: "cue" }), [report]),
    onHangUp: endAs,
  });

  const stopEnding = ending.stop;

  const endFromOutside = useCallback(
    (reason: CallEndReason) => {
      stopEnding();
      endAs(reason);
    },
    [endAs, stopEnding],
  );

  const objectives = useCallObjectives({
    checkObjectives: actions.checkObjectives,
    conversation,
    getConnectionId: connection.getConnectionId,
    getTurns,
    metBefore: earlier.metLabels,
    onResult: ending.checked,
  });

  const { metLabels } = objectives;
  const liveSession = phase === "live" ? session : null;
  const { muted, mutedRef, toggleMute } = useCallMute(liveSession);
  const problem = useCallProblem({ phase, release, setPhase });
  const failCall = problem.fail;

  const fail = useCallback(
    (error: LiveCallError, limit: CallLimit | null = null) => {
      stopEnding();
      report.send(error === "dropped" ? "dropped" : "failed");
      failCall(error, limit);
    },
    [failCall, report, stopEnding],
  );

  const input = useLearnerInput({
    dispatch: ending.dispatch,
    mutedRef,
    onLearnerWords: objectives.onLearnerWords,
    record: report.record,
  });

  const { sendText, sendWaitingReplies } = useTypedReplies({
    isConnecting: phase === "connecting",
    onSent: input.onSent,
    script: ending.callLength?.script ?? null,
    session: liveSession,
    turnsRef,
    updateTurns,
  });

  const endAtDeadline = useCallback(() => endFromOutside("hardStop"), [endFromOutside]);

  const handleEvent = useLiveCallEvents({
    begin: ending.begin,
    dispatch: ending.dispatch,
    hangUp: endAtDeadline,
    onLearnerWords: input.onWords,
    onLive: input.onLive,
    onTurnEnded: objectives.onTurnEnded,
    phaseRef,
    report,
    sendWaitingReplies,
    sessionRef,
    setPhase,
    turnsRef,
    updateTurns,
  });

  const [microphoneProblem, setMicrophoneProblem] = useState<MicrophoneProblem | null>(null);

  const { cancelStart, start } = useConnectCall({
    fail,
    handleEvent,
    hear: input.hear,
    keepAudio: microphone.keep,
    keepSession,
    onMicrophoneProblem: setMicrophoneProblem,
    onReserved: report.reserved,
    phaseRef,
    prepare: soFar.prepare,
    reserve: connection.reserve,
    setPhase,
    stopEnding,
    tappedAudio,
  });

  const live = ending.callLength !== null;

  const { getSpokenMs } = input;

  const getCallSoFar = useCallback(
    () => carry({ live, metLabels, spokenMs: getSpokenMs() }),
    [carry, getSpokenMs, live, metLabels],
  );

  const finish = useCallFinish({ getCallSoFar, release, settle: connection.settle });

  const { end, leave } = useCallLifecycle({
    cancelStart,
    continuing: soFar.continuing,
    endFromOutside,
    endOnHide: connection.endOnHide,
    fail,
    phase,
    phaseRef,
    release,
    report,
  });

  return {
    continuing: soFar.continuing,
    elapsedSeconds: ending.elapsedSeconds,
    end,
    error: problem.error,
    finish,
    getCallSoFar,
    leave,
    limit: problem.limit,
    metLabels,
    micBlocked: microphone.blocked,
    /** A call started again without the intro couldn't use the microphone: ask the learner. */
    microphoneProblem,
    muted,
    onTyping: input.onTyping,
    phase,
    reconnecting: connection.reconnecting,
    sendText,
    settle: connection.settle,
    start,
    toggleMute,
    turn: ending.view,
    turns: soFar.savedTurns,
  };
}

export type LiveCall = ReturnType<typeof useLiveCall>;
