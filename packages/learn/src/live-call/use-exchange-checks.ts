"use client";

import { type ConversationTurn } from "@zoonk/core/live-calls/conversation-turn-contract";
import { useCallback, useRef } from "react";
import { type ExchangeCheck } from "./live-call-ending-event";

/**
 * Asks the server about each exchange once the character answered it; one check at a time, the
 * latest last. `onChecked` gets when the transcript it read was taken.
 */
export function useExchangeChecks({
  check,
  getConnectionId,
  getTurns,
  onChecked,
}: {
  /** Null when the check didn't run. Left out, the call goes on without any. */
  check?: (input: {
    connectionId: string;
    turns: ConversationTurn[];
  }) => Promise<ExchangeCheck | null>;
  getConnectionId: () => string | null;
  getTurns: () => ConversationTurn[];
  onChecked: (check: ExchangeCheck & { snapshotAt: number }) => void;
}) {
  const running = useRef(false);
  const unread = useRef(false);
  const waiting = useRef(false);

  const checkOnce = useCallback(async () => {
    const snapshotAt = Date.now();
    const connectionId = getConnectionId();
    unread.current = false;
    waiting.current = false;

    if (!check || !connectionId) {
      return;
    }

    const found = await check({ connectionId, turns: getTurns() }).catch(() => null);

    if (found) {
      onChecked({ ...found, snapshotAt });
    }
  }, [check, getConnectionId, getTurns, onChecked]);

  const onLearnerWords = useCallback(() => {
    unread.current = true;
  }, []);

  const onTurnEnded = useCallback(async () => {
    waiting.current = unread.current;

    if (running.current) {
      return;
    }

    running.current = true;

    while (waiting.current) {
      // oxlint-disable-next-line no-await-in-loop -- Each check reads what the one before left unread.
      await checkOnce();
    }

    running.current = false;
  }, [checkOnce]);

  return { onLearnerWords, onTurnEnded };
}
