"use client";

import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useCallback, useMemo, useRef } from "react";
import { type CallHangUpReason } from "./live-call-ending-state";
import {
  NO_REPLY_GAPS,
  type ReplyGapEvent,
  recordReplyGap,
  summarizeReplyGaps,
} from "./live-call-report";
import { type TranscriptTurn, toConversationTurns } from "./live-call-transcript";

export type CallReport = ReturnType<typeof useCallReport>;

export type CallEndReason = CallHangUpReason | "dropped" | "failed" | "learnerEnded";

export type EndedCall = {
  /** 0 for a call that never went live. */
  durationSeconds: number;
  learnerTurns: number;
  reason: CallEndReason;
  replyGaps: ReturnType<typeof summarizeReplyGaps>;
  talkSeconds: number;
};

/**
 * Reports each connection once, however it ended, so dropped and failed calls count too. A call
 * refused before it was reserved had no connection and reports nothing.
 */
export function useCallReport({
  getConnectionTurns,
  onEnded,
}: {
  getConnectionTurns: () => TranscriptTurn[];
  onEnded?: (call: EndedCall) => void;
}) {
  const gaps = useRef(NO_REPLY_GAPS);
  const call = useRef<{ liveAt: number | null; talkSeconds: number } | null>(null);
  const sent = useRef(false);

  const record = useCallback((event: ReplyGapEvent) => {
    gaps.current = recordReplyGap(gaps.current, event);
  }, []);

  const reserved = useCallback((talkSeconds: number) => {
    call.current = { liveAt: null, talkSeconds };
  }, []);

  const live = useCallback(() => {
    if (call.current) {
      call.current.liveAt = Date.now();
    }
  }, []);

  const send = useCallback(
    (reason: CallEndReason) => {
      const current = call.current;

      if (!current || sent.current) {
        return;
      }

      sent.current = true;
      const at = Date.now();
      const turns = toConversationTurns(getConnectionTurns());

      onEnded?.({
        durationSeconds:
          current.liveAt === null ? 0 : Math.round((at - current.liveAt) / MS_PER_SECOND),
        learnerTurns: turns.filter((turn) => turn.speaker === "learner").length,
        reason,
        replyGaps: summarizeReplyGaps(gaps.current),
        talkSeconds: current.talkSeconds,
      });
    },
    [getConnectionTurns, onEnded],
  );

  return useMemo(() => ({ live, record, reserved, send }), [live, record, reserved, send]);
}
