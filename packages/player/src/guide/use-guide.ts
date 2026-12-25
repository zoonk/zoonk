import { type PracticeGuide } from "@zoonk/core/library/activities/guide/guide-contract";
import { addPress, finishTurn, readTurn } from "@zoonk/core/library/activities/guide/turn-progress";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useState } from "react";
import { type GuideWork, turnWork } from "./guide-work";

/** One practice's turns: which one shows, what's been pressed on it, and going on or back. */
export function useGuide({
  guide,
  isReviewing,
  onFinish,
  onLeaveBack,
  onWork,
  silent,
  work,
}: {
  guide: PracticeGuide;
  /** The practice is finished: its turns only show what was done. */
  isReviewing: boolean;
  onFinish: (work: GuideWork) => void;
  /** Null where nothing comes before the practice. */
  onLeaveBack: (() => void) | null;
  onWork: (work: GuideWork, waits?: boolean) => void;
  silent: boolean;
  work: GuideWork;
}) {
  /** Behind the furthest turn while the learner rereads. */
  const [viewed, setViewed] = useState<number | null>(null);
  const index = Math.min(viewed ?? work.at, guide.turns.length - 1);
  const turn = guide.turns[index] ?? guide.turns[0];

  if (!turn) {
    return null;
  }

  const isPast = isReviewing || index < work.at;
  const done = turnWork(work, turn);
  const progress = readTurn(turn, done);

  function press(id: string, { shown = false } = {}) {
    if (isPast || !turn || progress.isDone) {
      return;
    }

    const presses = shown ? [...done.presses, ...finishTurn(turn, done)] : addPress(turn, done, id);

    const after = readTurn(turn, { presses, shown });

    onWork({
      ...work,
      presses: { ...work.presses, [turn.id]: presses },
      shown: shown ? [...work.shown, turn.id] : work.shown,
    });

    if (turn.move.kind !== "look" && (after.isDone || after.missed)) {
      playSound(after.isDone ? "right" : "miss", { silent });
    }
  }

  function next() {
    if (index < work.at) {
      setViewed(index + 1);
    } else if (isReviewing || index === guide.turns.length - 1) {
      onFinish(work);
    } else {
      setViewed(null);
      onWork({ ...work, at: index + 1 });
    }
  }

  return {
    back: () => (index === 0 ? onLeaveBack?.() : setViewed(index - 1)),
    canGoBack: index > 0 || onLeaveBack !== null,
    index,
    isLast: index === guide.turns.length - 1,
    isPast,
    next,
    press,
    presses: done.presses,
    progress,
    showMe: () => press("", { shown: true }),
    shown: done.shown,
    turn,
    type: (text: string) => onWork({ ...work, typing: { ...work.typing, [turn.id]: text } }, true),
    typing: work.typing[turn.id] ?? "",
  };
}

export type GuidePlay = NonNullable<ReturnType<typeof useGuide>>;
