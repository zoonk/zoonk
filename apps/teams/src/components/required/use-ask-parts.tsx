"use client";

import { useState } from "react";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";

/** What a course needs from the company, one question after the other. `onDone` runs once nothing is missing. */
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
  const [asked, setAsked] = useState<{ onDone: () => void } | null>(null);
  // The page may not have read the last answer yet.
  const [answered, setAnswered] = useState<readonly PartRow["id"][]>([]);
  const missing = rows.filter(({ id, isMissing }) => isMissing && !answered.includes(id));
  const [next, ...later] = missing;

  const ask = (onDone: () => void) => {
    if (next) {
      setAsked({ onDone });
    } else {
      onDone();
    }
  };

  const sheet = asked && next && (
    <PartSheet
      company={company}
      isAsked
      key={next.id}
      onClose={() => setAsked(null)}
      onSaved={() => {
        setAnswered([...answered, next.id]);

        if (later.length === 0) {
          setAsked(null);
          asked.onDone();
        }
      }}
      part={part}
      row={next}
      trainingId={trainingId}
    />
  );

  return { ask, sheet };
}
