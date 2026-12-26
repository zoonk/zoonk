"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { type RefObject, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { listenForCommandPaletteOpen } from "../lib/command-palette-event";
import { useShortcut } from "./use-keyboard";

export const MIN_QUERY_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

export function useCommandPaletteSearch<TResults>({
  emptyResults,
  minQueryLength = MIN_QUERY_LENGTH,
  onSearch,
}: {
  emptyResults: TResults;
  minQueryLength?: number;
  onSearch: (query: string) => Promise<TResults>;
}): {
  closePalette: () => void;
  isOpen: boolean;
  isPending: boolean;
  query: string;
  returnFocusRef: RefObject<HTMLElement | null>;
  results: TResults;
  setQuery: (query: string) => void;
} {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TResults>(emptyResults);
  const [isPending, startTransition] = useTransition();
  const requestIdRef = useRef(0);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const open = useCallback(() => {
    if (isOpen) {
      return;
    }

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    setIsOpen(true);
  }, [isOpen]);

  const handleQueryChange = useCallback(
    (value: string) => {
      setQuery(value);

      if (value.trim().length < minQueryLength) {
        requestIdRef.current += 1;
        setResults(emptyResults);
      }
    },
    [emptyResults, minQueryLength],
  );

  const closePalette = useCallback(() => {
    requestIdRef.current += 1;
    setIsOpen(false);
    setQuery("");
    setResults(emptyResults);
  }, [emptyResults]);

  const toggle = useCallback(() => {
    if (isOpen) {
      closePalette();
      return;
    }

    open();
  }, [closePalette, isOpen, open]);

  useShortcut("search", toggle);

  useEffect(
    () =>
      listenForCommandPaletteOpen((initial) => {
        open();

        if (initial) {
          handleQueryChange(initial);
        }
      }),
    [handleQueryChange, open],
  );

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
    }, SEARCH_DEBOUNCE_MS);

    return () => globalThis.clearTimeout(timeoutId);
  }, [query, minQueryLength, onSearch, emptyResults]);

  return {
    closePalette,
    isOpen,
    isPending,
    query,
    results: query.trim().length < minQueryLength ? emptyResults : results,
    returnFocusRef,
    setQuery: handleQueryChange,
  };
}
