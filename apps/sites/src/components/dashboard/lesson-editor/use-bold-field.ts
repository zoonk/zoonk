"use client";

import { MAX_SCREEN_TEXT } from "@zoonk/core/content-fixes/handlers/lesson-screens/limits";
import { fromBoldParts, isRangeBold, toBoldParts, toggleBold } from "@zoonk/utils/bold-parts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawParts, readParts, readSelection, select } from "./bold-dom";

const AT_END = { end: Number.POSITIVE_INFINITY, start: Number.POSITIVE_INFINITY };

/**
 * A field that holds a line as it reads, its bold as bold. The browser owns what's inside while
 * someone types; `value` keeps the lesson's own format.
 */
export function useBoldField({
  onChange,
  value,
}: {
  onChange: (text: string) => void;
  value: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useRef<string | null>(null);
  /** A line that was longer when it was opened may stay that long. */
  const longest = useRef(Math.max(MAX_SCREEN_TEXT, value.length));
  const [isBold, setIsBold] = useState(false);

  // Only for text that came from outside the field: drawing over someone's typing loses their place.
  useLayoutEffect(() => {
    const field = ref.current;

    if (field && drawn.current !== value) {
      drawParts(field, toBoldParts(value));
      drawn.current = value;
      field.focus();
      select(field, AT_END);
    }
  }, [value]);

  useEffect(() => {
    function read() {
      const field = ref.current;
      const picked = field && readSelection(field);

      if (picked) {
        setIsBold(isRangeBold(readParts(field), picked));
      }
    }

    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, []);

  function save(field: HTMLElement) {
    const text = fromBoldParts(readParts(field));

    if (text.length > longest.current) {
      drawParts(field, toBoldParts(value));
      select(field, AT_END);
      return;
    }

    drawn.current = text;
    onChange(text);
  }

  function toggle() {
    const field = ref.current;
    const picked = field && readSelection(field);

    if (picked) {
      const parts = toggleBold(readParts(field), picked);
      drawParts(field, parts);
      select(field, picked);
      setIsBold(isRangeBold(parts, picked));
      save(field);
    }
  }

  return { isBold, ref, save, toggle };
}
