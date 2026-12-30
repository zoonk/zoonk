"use client";

import { fromBoldParts, isRangeBold, toBoldParts, toggleBold } from "@zoonk/utils/bold-parts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawParts, readParts, readSelection, select } from "./bold-dom";

const AT_END = { end: Number.POSITIVE_INFINITY, start: Number.POSITIVE_INFINITY };

/** What's selected, or the sentence they're in. */
function readPicked(field: HTMLElement, language: string): string {
  const picked = readSelection(field);

  const text = readParts(field)
    .map((part) => part.text)
    .join("");

  if (!picked || picked.end > picked.start) {
    return text.slice(picked?.start, picked?.end).trim();
  }

  const sentences = new Intl.Segmenter(language, { granularity: "sentence" }).segment(text);
  const around = [...sentences].find((row) => picked.start <= row.index + row.segment.length);
  return around?.segment.trim() ?? "";
}

/**
 * A field that holds a line as it reads, its bold as bold. The browser owns what's inside while
 * someone types; `value` keeps the lesson's own format.
 */
export function useBoldField({
  focuses = true,
  language,
  onChange,
  value,
}: {
  /** Whether text from outside puts the keyboard there, as it does in a line someone just opened. */
  focuses?: boolean;
  language: string;
  onChange: (text: string) => void;
  value: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useRef<string | null>(null);
  const [isBold, setIsBold] = useState(false);
  const [pickedText, setPickedText] = useState("");

  // Only for text that came from outside the field: drawing over someone's typing loses their place.
  useLayoutEffect(() => {
    const field = ref.current;

    if (field && drawn.current !== value) {
      drawParts(field, toBoldParts(value));
      drawn.current = value;

      if (focuses || document.activeElement === field) {
        field.focus();
        select(field, AT_END);
      }
    }
  }, [focuses, value]);

  useEffect(() => {
    function read() {
      const field = ref.current;
      const picked = field && readSelection(field);

      if (picked) {
        setIsBold(isRangeBold(readParts(field), picked));
        setPickedText(readPicked(field, language));
      }
    }

    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [language]);

  function save(field: HTMLElement) {
    const text = fromBoldParts(readParts(field));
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

  return { isBold, pickedText, ref, save, toggle };
}
