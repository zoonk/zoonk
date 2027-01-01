"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MIN_QUERY_LENGTH, useCommandPalette } from "./use-command-palette";

const SEARCH_DEBOUNCE_MS = 300;

export function useCommandPaletteSearch<TResults>({
  debounceMs = SEARCH_DEBOUNCE_MS,
  emptyResults,
  onSearch,
}: {
  debounceMs?: number;
  emptyResults: TResults;
  onSearch: (query: string) => Promise<TResults>;
}): ReturnType<typeof useCommandPalette> & { isPending: boolean; results: TResults } {
  const [results, setResults] = useState<TResults>(emptyResults);
  const [isPending, startTransition] = useTransition();
  const requestIdRef = useRef(0);

  const forgetResults = useCallback(
    (typed: string) => {
      if (typed.trim().length < MIN_QUERY_LENGTH) {
        requestIdRef.current += 1;
        setResults(emptyResults);
      }
    },
    [emptyResults],
  );

  const palette = useCommandPalette({ onType: forgetResults });
  const { query } = palette;

  useEffect(() => {
    const trimmedQuery = query.trim();
    requestIdRef.current += 1;

    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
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
  }, [query, debounceMs, onSearch, emptyResults]);

  return {
    ...palette,
    isPending,
    results: query.trim().length < MIN_QUERY_LENGTH ? emptyResults : results,
  };
}
