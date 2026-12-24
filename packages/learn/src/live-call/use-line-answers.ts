"use client";

import { type RefObject, useCallback, useRef } from "react";
import { type CallEndingEvent, type ExchangeCheck } from "./live-call-ending-event";
import { type LiveCallSession } from "./live-call-session";
import { type LiveCallEvent } from "./live-call-wire";

/** What our server found in one line, while the character was already answering it. */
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
  /** The rest of the line before, which they stopped in the middle of. */
  goesOn: boolean;
  line: string;
  /** The words the character starts this answer with, once they're written. */
  started: Promise<string>;
}) => Promise<LineAnswer | null>;

type Line = {
  answered: string;
  goesOn: boolean;
  settle: (started: string) => void;
  started: Promise<string>;
};

/** A line whose answer nobody wrote doesn't hold the ones after it. */
const STARTED_WAIT_MS = 6000;

function openLine({ answered, goesOn }: Pick<Line, "answered" | "goesOn">): Line {
  const { promise, resolve } = Promise.withResolvers<string>();
  setTimeout(() => resolve(""), STARTED_WAIT_MS);
  return { answered, goesOn, settle: resolve, started: promise };
}

/**
 * For a call whose rules live on our server: each line goes there as soon as it's over, one after the
 * other, and what comes back is what the character may say next. A line our server didn't hear is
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
  const answers = useRef<string[]>([]);
  const current = useRef<Line | null>(null);
  const last = useRef<Promise<void>>(Promise.resolve());

  const apply = useCallback(
    (found: LineAnswer, line: Line) => {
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

      if (
        found.goOn !== null &&
        !isPast &&
        session.say(found.goOn, { isForLastLine: !found.leaves })
      ) {
        // Its turn goes on until those words were heard, so nothing ends the call before them.
        dispatch({ at: Date.now(), type: "turnStarted" });
      }

      if (found.leaves) {
        leave();
      } else {
        session.instruct(found.note);
      }
    },
    [checked, dispatch, sessionRef],
  );

  const hear = useCallback(
    async (text: string, line: Line) => {
      const { answered, goesOn, started } = line;
      const connectionId = getConnectionId();

      if (hearLine && connectionId) {
        const found = await hearLine({ answered, connectionId, goesOn, line: text, started }).catch(
          () => null,
        );

        if (found) {
          apply(found, line);
        }
      }
    },
    [apply, getConnectionId, hearLine],
  );

  const onLine = useCallback(
    (event: Extract<LiveCallEvent, { type: "answered" | "lineOver" }>) => {
      if (!hearLine) {
        return;
      }

      const { text } = event;

      if (event.type === "answered") {
        answers.current.push(text);
        current.current?.settle(text);
        return;
      }

      const line = openLine({ answered: answers.current.join(" "), goesOn: event.goesOn });
      answers.current = [];
      current.current = line;
      last.current = last.current.then(() => hear(text, line));
    },
    [hear, hearLine],
  );

  return onLine;
}
