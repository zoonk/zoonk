"use client";

import { useState } from "react";
import { StepsGuard } from "../steps/steps-guard";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";

export type AskedParts = { part: Part; rows: readonly PartRow[]; trainingId: string };

type Asked = { left: readonly PartRow[]; of: number; onDone: () => void };

/** What a course needs from the company, one question after the other. `onDone` runs once each was answered or left. */
export function useAskParts({ company, part, rows, trainingId }: AskedParts & { company: string }) {
  // Kept from the press: the page reads each answer as it's saved, and drops the questions that can wait.
  const [asked, setAsked] = useState<Asked | null>(null);
  const [next, ...later] = asked?.left ?? [];

  // A sheet that's kept over the pages has the rows and the answers it was opened with.
  const [saved, setSaved] = useState<readonly string[]>([]);
  const [picked, setPicked] = useState<Partial<Part>>({});
  const missing = rows.filter(({ id, isMissing }) => isMissing && !saved.includes(id));

  const ask = (onDone: () => void) => {
    if (missing.length > 0) {
      setAsked({ left: missing, of: missing.length, onDone });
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
    <StepsGuard shown={next.id}>
      <PartSheet
        company={company}
        isAsked
        key={next.id}
        onClose={() => setAsked(null)}
        onLater={next.canWait ? goOn : undefined}
        onSaved={(said) => {
          setSaved((before) => [...before, next.id]);
          setPicked((before) => ({ ...before, ...said }));
          goOn();
        }}
        part={{ ...part, ...picked }}
        row={next}
        step={{ at: asked.of - later.length, of: asked.of }}
        trainingId={trainingId}
      />
    </StepsGuard>
  );

  return { ask, left: missing.length, sheet };
}
