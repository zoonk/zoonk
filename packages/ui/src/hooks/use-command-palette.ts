"use client";

import { type RefObject, useCallback, useRef, useState } from "react";
import { useShortcut } from "./use-keyboard";

export const MIN_QUERY_LENGTH = 2;

/** A palette opened by its shortcut or `open`: what's typed in it, gone once it closes. */
export function useCommandPalette({ onType }: { onType?: (query: string) => void } = {}): {
  closePalette: () => void;
  isOpen: boolean;
  open: () => void;
  query: string;
  returnFocusRef: RefObject<HTMLElement | null>;
  setQuery: (query: string) => void;
} {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const type = useCallback(
    (value: string) => {
      setQuery(value);
      onType?.(value);
    },
    [onType],
  );

  const open = useCallback(() => {
    if (isOpen) {
      return;
    }

    const focused = document.activeElement;

    // Given the whole page, closing would focus its first link, "Skip to content".
    returnFocusRef.current =
      focused instanceof HTMLElement && focused !== document.body ? focused : null;

    setIsOpen(true);
  }, [isOpen]);

  const closePalette = useCallback(() => {
    setIsOpen(false);
    type("");
  }, [type]);

  useShortcut("search", isOpen ? closePalette : open);

  return { closePalette, isOpen, open, query, returnFocusRef, setQuery: type };
}
