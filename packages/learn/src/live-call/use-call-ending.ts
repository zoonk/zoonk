"use client";

import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { type CallLength, type TimedCue, takeDueCue } from "./live-call-clock";
import {
  type CallEndingView,
  canSendCue,
  getCallEndingView,
  startCallEnding,
  stepCallEnding,
} from "./live-call-ending";
import { type CallEndingEvent, type ExchangeCheck } from "./live-call-ending-event";
import {
  type CallEndingCommand,
  type CallEndingState,
  type CallHangUpReason,
} from "./live-call-ending-state";
import { type LiveCallSession } from "./live-call-session";

const TICK_MS = 250;

const NO_CUES: readonly TimedCue[] = [];

type RunningCall = { length: CallLength; session: LiveCallSession; state: CallEndingState };

function isSameView(first: CallEndingView | null, second: CallEndingView) {
  return (
    first !== null &&
    Object.entries(second).every(([key, value]) => Reflect.get(first, key) === value)
  );
}

/**
 * Runs the call's ending (`live-call-ending.ts`) on the clock and the call's events, and sends the
 * cues it asks for. The task's own timed cues stop once the ending started.
 */
export function useCallEnding({
  timedCues = NO_CUES,
  cuesSent,
  onCue,
  onHangUp,
}: {
  timedCues?: readonly TimedCue[];
  cuesSent: RefObject<number>;
  /** Any cue went out, which the character's next words may answer instead of the learner. */
  onCue: () => void;
  onHangUp: (reason: CallHangUpReason) => void;
}) {
  const running = useRef<RunningCall | null>(null);
  const [view, setView] = useState<CallEndingView | null>(null);
  const [clockFrom, setClockFrom] = useState<number | null>(null);
  const [callLength, setCallLength] = useState<CallLength | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const run = useCallback(
    (call: RunningCall, commands: CallEndingCommand[]) => {
      for (const command of commands) {
        switch (command.type) {
          case "cue":
            call.session.say(call.length.script.cues[command.cue]);
            onCue();
            break;
          case "hangUp":
            onHangUp(command.reason);
            break;
          case "lastReply":
            call.session.lastReply(call.length.script.cues.lastReply);
            break;
          case "say":
            call.session.say(command.text);
            onCue();
            break;
          case "stopListening":
            call.session.setMuted(true);
            break;
          default:
            command satisfies never;
        }
      }
    },
    [onCue, onHangUp],
  );

  const dispatch = useCallback(
    (event: CallEndingEvent) => {
      const call = running.current;

      if (!call) {
        return;
      }

      const step = stepCallEnding(call.state, event);
      call.state = step.state;
      const next = getCallEndingView(step.state, event.at);
      setView((current) => (isSameView(current, next) ? current : next));
      run(call, step.commands);
    },
    [run],
  );

  const begin = useCallback(
    (session: LiveCallSession, length: CallLength) => {
      const at = Date.now();
      const from = length.clockFrom ?? at;

      const start = startCallEnding({
        at,
        hardStopAt: length.hardStopAt,
        talkEndsAt: from + length.talkMs,
        timing: length.script.timing,
        wrapUp: length.script.wrapUp,
      });

      const call: RunningCall = { length, session, state: start.state };
      running.current = call;
      setCallLength(length);
      setClockFrom(from);
      setElapsedSeconds(Math.floor((at - from) / MS_PER_SECOND));
      setView(getCallEndingView(start.state, at));
      run(call, start.commands);
      dispatch({ at, type: "tick" });
    },
    [dispatch, run],
  );

  const checked = useCallback(
    (result: ExchangeCheck & { snapshotAt: number }) => {
      dispatch({ ...result, at: Date.now(), type: "checked" });
    },
    [dispatch],
  );

  useEffect(() => {
    if (clockFrom === null) {
      return;
    }

    const timer = setInterval(() => {
      const call = running.current;

      if (!call || call.state.ended) {
        clearInterval(timer);
        return;
      }

      const at = Date.now();
      const elapsed = Math.floor((at - clockFrom) / MS_PER_SECOND);
      setElapsedSeconds(elapsed);
      dispatch({ at, type: "tick" });

      const sent = cuesSent.current;
      const due = takeDueCue({ cues: timedCues, elapsedSeconds: elapsed, sent });

      // A timed cue starts the character talking, so it waits for a gap, and stays due until then.
      const open = call.state.greeted && !call.state.reason && canSendCue(call.state, at);

      if (due && open && call.session.instruct(due.cue.say)) {
        cuesSent.current = due.sent;
        onCue();
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [clockFrom, dispatch, timedCues, cuesSent, onCue]);

  // A call ended or failed from outside (End, a drop, the server's hangup) stops its clock, so a
  // late tick or check can't end it once more, or save a call the learner may still call again.
  const stop = useCallback(() => {
    running.current = null;
    setClockFrom(null);
  }, []);

  return { begin, callLength, checked, dispatch, elapsedSeconds, stop, view };
}
