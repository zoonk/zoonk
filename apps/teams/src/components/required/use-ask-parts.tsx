"use client";

import { useState } from "react";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";

type Asked = { left: readonly PartRow[]; onDone: () => void };

/** What a course needs from the company, one question after the other. `onDone` runs once each was answered or left. */
export function useAskParts({
  company,
  part,
  rows,
  trainingId,
}: {
  company: string;
  part: Part;
  rows: readonly PartRow[];
  trainingId: string;
}) {
  // Kept from the press: the page reads each answer as it's saved, and drops the questions that can wait.
  const [asked, setAsked] = useState<Asked | null>(null);
  const [next, ...later] = asked?.left ?? [];

  const ask = (onDone: () => void) => {
    const left = rows.filter(({ isMissing }) => isMissing);

    if (left.length > 0) {
      setAsked({ left, onDone });
    } else {
      onDone();
    }
  };

  const goOn = () => {
    if (later.length > 0) {
      setAsked((before) => before && { ...before, left: later });
      return;
    }

    setAsked(null);
    asked?.onDone();
  };

  const sheet = asked && next && (
    <PartSheet
      company={company}
      isAsked
      key={next.id}
      onClose={() => setAsked(null)}
      onLater={next.canWait ? goOn : undefined}
      onSaved={goOn}
      part={part}
      row={next}
      trainingId={trainingId}
    />
  );

  return { ask, sheet };
}
