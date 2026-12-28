"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { z } from "zod";
import { getFromBrowser } from "../lib/api/browser-api";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";

const knownSchema = z.object({ lineIds: z.array(z.string()) });
const NONE: ReadonlySet<string> = new Set();

/** The page is the same for everyone, so what this person already knows arrives after it. */
export function useKnownLines(openingId: string): ReadonlySet<string> {
  const { status } = useLearnerSummary();
  const [known, setKnown] = useState<{ ids: ReadonlySet<string>; openingId: string } | null>(null);

  useEffect(() => {
    const leaving = new AbortController();

    const read = async () => {
      const response = await getFromBrowser(`/v1/me/openings/${openingId}/known-lines`);

      const { data } = await safeAsync<unknown>(async () =>
        response?.ok ? response.json() : null,
      );

      const lines = knownSchema.safeParse(data).data;

      if (lines && !leaving.signal.aborted) {
        setKnown({ ids: new Set(lines.lineIds), openingId });
      }
    };

    if (status === "ready") {
      void read();
    }

    return () => leaving.abort();
  }, [openingId, status]);

  return known?.openingId === openingId ? known.ids : NONE;
}
