"use client";

import { type LanguageConversationSetup } from "@zoonk/core/language/conversations/conversation-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { type CallLimit, received } from "../../_components/help-limit-notice";

export type LiveCallSetup = Pick<
  LanguageConversationSetup,
  | "connectionId"
  | "continuesCall"
  | "deadlineAt"
  | "script"
  | "seconds"
  | "sessionUrl"
  | "talkSeconds"
>;

export type ConversationConnection =
  | { setup: LiveCallSetup; status: "ready" }
  | { limit: CallLimit; status: "limit" }
  | {
      status:
        | "callInProgress"
        | "callsPaused"
        | "ended"
        | "failed"
        | "plusRequired"
        | "previousConnectionClosing";
    };

export type CallConnectionActions = {
  connect: () => Promise<ConversationConnection>;
  /** Tells the server the learner left the call, which settles it. False when it didn't hear. */
  end: (connectionId: string) => Promise<boolean>;
};

const FAILED = { status: "failed" } as const;

export function useCallConnection(actions: CallConnectionActions) {
  const [reconnecting, setReconnecting] = useState(false);
  const actionsRef = useRef(actions);
  const connectionId = useRef<string | null>(null);
  const sessionUrl = useRef<string | null>(null);
  const ending = useRef<Promise<void> | null>(null);
  const told = useRef(false);

  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  /** Best effort, once: a call the server didn't hear about settles at the next one or its deadline. */
  const end = useCallback(async () => {
    const id = connectionId.current;

    if (id) {
      ending.current ??= actionsRef.current
        .end(id)
        .catch(() => false)
        .then((heard) => {
          told.current ||= heard;
          ending.current = heard ? ending.current : null;
        });

      await ending.current;
    }
  }, []);

  // A tab can close with End still queued behind a Server Action. Send the keepalive once even then.
  const endOnHide = () => {
    const url = sessionUrl.current;

    if (url && !told.current) {
      told.current = true;
      void fetch(url, { keepalive: true, method: "DELETE" }).catch(() => null);
    }
  };

  const reserving = useRef<Promise<unknown>>(Promise.resolve());

  const reserveOnce = useCallback(
    async ({ isCurrent }: { isCurrent: () => boolean }): Promise<ConversationConnection | null> => {
      const connect = () => actionsRef.current.connect().catch(() => FAILED);

      const retry = async () => {
        setReconnecting(true);
        return connect();
      };

      const first = await connect();

      const answer =
        first.status === "previousConnectionClosing" && isCurrent() ? await retry() : first;

      if (answer.status === "limit") {
        return { ...answer, limit: received(answer.limit) };
      }

      if (answer.status !== "ready") {
        return answer;
      }

      // Kept even when the start was dropped meanwhile: completion must name the latest connection.
      connectionId.current = answer.setup.connectionId;

      if (!isCurrent()) {
        void end();
        return null;
      }

      sessionUrl.current = answer.setup.sessionUrl;
      return answer;
    },
    [end],
  );

  const reserve = useCallback(
    (start: Parameters<typeof reserveOnce>[0]) => {
      const reserved = reserveOnce(start);
      reserving.current = reserved;
      return reserved;
    },
    [reserveOnce],
  );

  const getConnectionId = useCallback(() => connectionId.current, []);

  /** Resolves once a reservation still on its way has answered, so its connection is known. */
  const settle = useCallback(() => reserving.current, []);

  return { end, endOnHide, getConnectionId, reconnecting, reserve, settle };
}
