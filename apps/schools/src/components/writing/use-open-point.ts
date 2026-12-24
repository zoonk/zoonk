import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { useState } from "react";
import { flushSync } from "react-dom";

type Opened = { ids: string[]; isAsking: boolean; textId: string };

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

/** The last point opened or focused is the one a selection in the student's text belongs to. */
export function useOpenPoint({
  points,
  textId,
}: {
  points: readonly DecidedPoint[];
  textId: string;
}) {
  const [last, setLast] = useState<Opened | null>(null);
  const first = points.find((point) => isWaiting(point))?.id ?? null;

  const opened =
    last?.textId === textId ? last : { ids: first ? [first] : [], isAsking: false, textId };

  const openId = opened.ids.at(-1) ?? null;

  const open = (id: string | null, isAsking = opened.isAsking) => {
    flushSync(() => setLast({ ids: id ? [id] : [], isAsking, textId }));

    if (id) {
      show(id);
    }
  };

  return {
    /** Opens the first one left out of a text that's graded in part, and says whether there was one. */
    askForMissing: () => {
      const isGraded = points.some((point) => !isWaiting(point));

      if (isGraded && first) {
        open(first, true);
      }

      return isGraded && first !== null;
    },
    focus: (id: string) => {
      if (openId !== id) {
        setLast({ ...opened, ids: [...opened.ids.filter((other) => other !== id), id] });
      }
    },
    /** After a step is chosen. The points are the ones with it. */
    goOn: (from: string, after: readonly DecidedPoint[]) => {
      const next = findNext({ from, points: after });
      open(next);
      // What was pressed is gone, so the keyboard goes on from the point that's open now.
      document
        .querySelector<HTMLElement>(`[data-point="${next ?? from}"] button`)
        ?.focus({ preventScroll: true });
    },
    isAsking: opened.isAsking,
    openId,
    openIds: opened.ids,
    showPoint: (id: string) => open(id),
    // Folding the previous editor here would move the button being pressed by its whole height.
    toggle: (id: string) => {
      const ids = opened.ids.includes(id)
        ? opened.ids.filter((other) => other !== id)
        : [...opened.ids, id];

      setLast({ ...opened, ids });
    },
  };
}
