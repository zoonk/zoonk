"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MIN_QUERY_LENGTH, useCommandPalette } from "./use-command-palette";

const SEARCH_DEBOUNCE_MS = 300;

export function useCommandPaletteSearch<TResults>({
  debounceMs = SEARCH_DEBOUNCE_MS,
  emptyResults,
  minQueryLength = MIN_QUERY_LENGTH,
  onSearch,
}: {
  debounceMs?: number;
  emptyResults: TResults;
  minQueryLength?: number;
  onSearch: (query: string) => Promise<TResults>;
}): ReturnType<typeof useCommandPalette> & { isPending: boolean; results: TResults } {
  const [results, setResults] = useState<TResults>(emptyResults);
  const [isPending, startTransition] = useTransition();
  const requestIdRef = useRef(0);

  const forgetResults = useCallback(
    (typed: string) => {
      if (typed.trim().length < minQueryLength) {
        requestIdRef.current += 1;
        setResults(emptyResults);
      }
    },
    [emptyResults, minQueryLength],
  );

  const palette = useCommandPalette({ onType: forgetResults });
  const { query } = palette;

  useEffect(() => {
    const trimmedQuery = query.trim();
    requestIdRef.current += 1;

    if (trimmedQuery.length < minQueryLength) {
      return;
    }

    const currentRequestId = requestIdRef.current;

    const timeoutId = globalThis.setTimeout(() => {
      startTransition(async () => {
        try {
          const data = await untilNavigation(onSearch(trimmedQuery));

          if (data === LEFT) {
            return;
          }

          if (currentRequestId === requestIdRef.current) {
            setResults(data);
          }
        } catch {
          if (currentRequestId === requestIdRef.current) {
            setResults(emptyResults);
          }
        }
      });
    }, debounceMs);

    return () => globalThis.clearTimeout(timeoutId);
  }, [query, debounceMs, minQueryLength, onSearch, emptyResults]);

  return {
    ...palette,
    isPending,
    results: query.trim().length < minQueryLength ? emptyResults : results,
  };
}
