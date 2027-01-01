"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";

const NONE: ReadonlySet<string> = new Set();

/** The page is the same for everyone, so what this person already knows arrives after it. */
export function useKnownLines(openingId: string): ReadonlySet<string> {
  const { status } = useLearnerSummary();
  const [known, setKnown] = useState<{ ids: ReadonlySet<string>; openingId: string } | null>(null);

  useEffect(() => {
    const leaving = new AbortController();

    const read = async () => {
      // With what checks the answer, which nobody without an account downloads.
      const { data: lineIds } = await safeAsync(async () => {
        const { readKnownLines } = await import("./read-known-lines");
        return readKnownLines(openingId);
      });

      if (lineIds && !leaving.signal.aborted) {
        setKnown({ ids: new Set(lineIds), openingId });
      }
    };

    if (status === "ready") {
      void read();
    }

    return () => leaving.abort();
  }, [openingId, status]);

  return known?.openingId === openingId ? known.ids : NONE;
}
