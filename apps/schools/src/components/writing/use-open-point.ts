import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { useState } from "react";
import { flushSync } from "react-dom";

type Opened = { id: string | null; isAsking: boolean; textId: string };

const isWaiting = ({ level }: DecidedPoint) => level === null;

/** The point after this one that waits for its teacher, or the first one that does. */
function findNext({ from, points }: { from: string; points: readonly DecidedPoint[] }) {
  const place = points.findIndex(({ id }) => id === from);
  const inOrder = [...points.slice(place + 1), ...points.slice(0, place)];
  return inOrder.find((point) => isWaiting(point))?.id ?? null;
}

/** Moves as little as it can, so a teacher who already sees both stays where they are. */
function show(id: string) {
  for (const name of ["mark", "point"]) {
    document
      .querySelector(`[data-${name}="${id}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

/** Which point of a text is open: the first that waits, then the next one after each is graded. */
export function useOpenPoint({
  points,
  textId,
}: {
  points: readonly DecidedPoint[];
  textId: string;
}) {
  const [last, setLast] = useState<Opened | null>(null);
  const first = points.find((point) => isWaiting(point))?.id ?? null;
  const opened = last?.textId === textId ? last : { id: first, isAsking: false, textId };

  const open = (next: Partial<Opened>) => {
    flushSync(() => setLast({ ...opened, ...next }));

    if (next.id) {
      show(next.id);
    }
  };

  return {
    /** Opens the first one left out of a text that's graded in part, and says whether there was one. */
    askForMissing: () => {
      const isGraded = points.some((point) => !isWaiting(point));

      if (isGraded && first) {
        open({ id: first, isAsking: true });
      }

      return isGraded && first !== null;
    },
    /** After a step is chosen. The points are the ones with it. */
    goOn: (from: string, after: readonly DecidedPoint[]) => {
      const next = findNext({ from, points: after });
      open({ id: next });
      // What was pressed is gone, so the keyboard goes on from the point that's open now.
      document
        .querySelector<HTMLElement>(`[data-point="${next ?? from}"] button`)
        ?.focus({ preventScroll: true });
    },
    isAsking: opened.isAsking,
    openId: opened.id,
    toggle: (id: string, button?: HTMLButtonElement) => {
      const next = { id: opened.id === id ? null : id };

      if (!button) {
        open(next);
        return;
      }

      // Closing a point above this one takes its whole editor out from under the teacher's finger.
      const top = button.getBoundingClientRect().top;
      flushSync(() => setLast({ ...opened, ...next }));
      window.scrollBy({ behavior: "instant", top: button.getBoundingClientRect().top - top });
    },
  };
}
