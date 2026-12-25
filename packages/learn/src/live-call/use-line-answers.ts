"use client";

import { safeAsync } from "@zoonk/utils/error";
import { type RefObject, useCallback, useRef } from "react";
import { type CallEndingEvent, type ExchangeCheck } from "./live-call-ending-event";
import { type LiveCallSession } from "./live-call-session";
import { type LiveCallEvent } from "./live-call-wire";

export type LineAnswer = {
  /** The call ends now, with nothing more said. */
  endsNow: boolean;
  /** What the character goes on with, right behind the words it started with. */
  goOn: string | null;
  /** It leaves once that was said, whatever the person says meanwhile. */
  leaves: boolean;
  /** What the character is told before the next line. */
  note: string;
};

export type HearLine = (input: {
  /** What the character said since the line before. */
  answered: string;
  connectionId: string;
  /** It takes the place of the line before, which they stopped in the middle of. */
  goesOn: boolean;
  line: string;
}) => Promise<HeardLine | null>;

/** Our server has the line, and works on its answer. */
export type HeardLine = { answer: Promise<LineAnswer | null> };

type LineOver = Extract<LiveCallEvent, { type: "lineOver" }>;

/**
 * For a call whose rules live on our server: each line goes there as soon as it's over, one after the
 * other, and what comes back is what the character may say next. One that goes on from the last only
 * waits until our server has that one, which it then throws away. A line our server didn't hear is
 * dropped, and the character goes on by itself in the mood it had.
 */
export function useLineAnswers({
  connection: { getConnectionId },
  ending: { checked, dispatch },
  hearLine,
  sessionRef,
}: {
  connection: { getConnectionId: () => string | null };
  ending: {
    checked: (check: ExchangeCheck & { snapshotAt: number }) => void;
    dispatch: (event: CallEndingEvent) => void;
  };
  hearLine?: HearLine;
  sessionRef: RefObject<LiveCallSession | null>;
}) {
  const current = useRef<LineOver | null>(null);
  const sent = useRef<Promise<HeardLine | null>>(Promise.resolve(null));

  const apply = useCallback(
    (found: LineAnswer, line: LineOver) => {
      const session = sessionRef.current;

      const leave = () =>
        checked({ goodbye: false, left: { lastWords: null }, snapshotAt: Date.now() });

      if (!session) {
        return;
      }

      if (found.endsNow) {
        session.setMuted(true);
        leave();
        return;
      }

      if (found.leaves) {
        session.setMuted(true);
      }

      // Its last words are said whatever happens. Any others go with this line, never behind the next.
      const isPast = !found.leaves && current.current !== line;

      if (found.goOn !== null && !isPast && session.goOn(found.goOn, { isLast: found.leaves })) {
        // Its turn goes on until those words were heard, so nothing ends the call before them.
        dispatch({ at: Date.now(), type: "turnStarted" });
      }

      if (found.leaves) {
        leave();
      } else {
        session.tell(found.note);
      }
    },
    [checked, dispatch, sessionRef],
  );

  const send = useCallback(
    async (line: LineOver, before: Promise<HeardLine | null>): Promise<HeardLine | null> => {
      const held = await before;
      const connectionId = getConnectionId();

      if (!line.goesOn) {
        await held?.answer;
      }

      if (!hearLine || !connectionId) {
        return null;
      }

      const { answered, goesOn, text } = line;
      const heard = await safeAsync(() => hearLine({ answered, connectionId, goesOn, line: text }));

      if (!heard.data) {
        return null;
      }

      const answer = heard.data.answer
        .catch(() => null)
        .then((found) => {
          if (found) {
            apply(found, line);
          }

          return found;
        });

      return { answer };
    },
    [apply, getConnectionId, hearLine],
  );

  return useCallback(
    (line: LineOver) => {
      current.current = line;
      sent.current = send(line, sent.current);
    },
    [send],
  );
}
