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
  /** Reserves the call; `takeover` ends the learner's other open call first. */
  connect: (input: { takeover: boolean }) => Promise<ConversationConnection>;
  end: (
    connectionId: string,
  ) => Promise<
    | { endedAtDeadline: boolean; status: "closed" }
    | { status: "failed" | "previousConnectionClosing" }
  >;
};

const FAILED = { status: "failed" } as const;

/**
 * `end` resolves true once the server confirmed, which stays true, and false while it hasn't, so
 * asking again sends a new request.
 */
export function useCallConnection(actions: CallConnectionActions) {
  const [reconnecting, setReconnecting] = useState(false);
  const actionsRef = useRef(actions);
  const connectionId = useRef<string | null>(null);
  const sessionUrl = useRef<string | null>(null);
  const confirmed = useRef(false);
  const endedAtDeadline = useRef(false);
  const ending = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const end = useCallback((background = false): Promise<boolean> => {
    const id = connectionId.current;

    if (!id || confirmed.current) {
      return Promise.resolve(true);
    }

    // A hidden page can freeze before a Server Action runs. The save joins this same hangup.
    const url = sessionUrl.current;

    const close = () =>
      background && url
        ? fetch(url, { keepalive: true, method: "DELETE" }).then((response) => ({
            endedAtDeadline: false,
            status: response.ok ? "closed" : "failed",
          }))
        : actionsRef.current.end(id);

    ending.current ??= close()
      .then(
        (result) => {
          confirmed.current = result.status === "closed";
          endedAtDeadline.current = result.status === "closed" && result.endedAtDeadline;
          return confirmed.current;
        },
        () => false,
      )
      .finally(() => {
        ending.current = null;
      });

    return ending.current;
  }, []);

  const reserving = useRef<Promise<unknown>>(Promise.resolve());

  const reserveOnce = useCallback(
    async ({
      isCurrent,
      takeover,
    }: {
      isCurrent: () => boolean;
      takeover: boolean;
    }): Promise<ConversationConnection | null> => {
      const connect = () => actionsRef.current.connect({ takeover }).catch(() => FAILED);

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

  const endedByServer = useCallback(async () => (await end()) && endedAtDeadline.current, [end]);

  return { end, endedByServer, getConnectionId, reconnecting, reserve, settle };
}
