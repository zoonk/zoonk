"use client";

import { type LiveCallSetup } from "@zoonk/core/live-calls/live-call-setup-contract";
import { useCallback, useRef, useState } from "react";
import { getCallLength } from "./live-call-clock";
import { type CallSoFar, NO_CALL_YET, carryCallSoFar } from "./live-call-so-far";
import { toConversationTurns } from "./live-call-transcript";
import { useCallTranscript } from "./use-call-controls";

const SECONDS_PER_MINUTE = 60;

/**
 * The call so far, which this connection continues, or drops when the server says it opens a new
 * call: `prepare` decides on the server's answer. `continuing`: there's a dropped call to save.
 */
export function useCallSoFar({
  connection: { getConnectionId },
  earlier,
  minutes,
}: {
  connection: { getConnectionId: () => string | null };
  earlier: CallSoFar;
  minutes: number;
}) {
  const before = useRef(earlier);
  const cuesSent = useRef(earlier.cuesSent);
  const [startedOver, setStartedOver] = useState(false);
  const transcript = useCallTranscript(earlier.turns);
  const { turnsRef, updateTurns } = transcript;

  const getConnectionTurns = useCallback(
    () => turnsRef.current.slice(before.current.turns.length),
    [turnsRef],
  );

  const prepare = useCallback(
    (setup: LiveCallSetup, answeredAt: number) => {
      if (!setup.continuesCall) {
        updateTurns(getConnectionTurns());
        before.current = NO_CALL_YET;
        cuesSent.current = 0;
        setStartedOver(true);
      }

      return {
        length: getCallLength({ answeredAt, callSeconds: minutes * SECONDS_PER_MINUTE, setup }),
        turns: toConversationTurns(before.current.turns),
      };
    },
    [getConnectionTurns, minutes, updateTurns],
  );

  const carry = useCallback(
    ({ live, spokenMs }: { live: boolean; spokenMs: number }) =>
      carryCallSoFar({
        before: before.current,
        connectionId: getConnectionId(),
        cuesSent: cuesSent.current,
        live,
        spokenMs,
        turns: turnsRef.current,
      }),
    [getConnectionId, turnsRef],
  );

  return {
    ...transcript,
    carry,
    continuing: earlier.connectionId !== null && !startedOver,
    cuesSent,
    getConnectionTurns,
    prepare,
  };
}
