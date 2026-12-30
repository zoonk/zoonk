"use client";

import {
  fromBoldParts,
  isRangeBold,
  setBold,
  toBoldParts,
  toggleBold,
} from "@zoonk/utils/bold-parts";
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
  /** What's typed next at `at` is bold or plain, whatever the browser would make of it there. */
  const next = useRef<{ at: number; isBold: boolean } | null>(null);
  const isComposing = useRef(false);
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

      if (picked && !isComposing.current) {
        if (next.current?.at !== picked.start || picked.end > picked.start) {
          next.current = null;
        }

        setIsBold(next.current?.isBold || isRangeBold(readParts(field), picked));
        setPickedText(readPicked(field, language));
      }
    }

    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [language]);

  /** Makes what was typed since a press of bold as that press asked. */
  function settle(field: HTMLElement) {
    const picked = readSelection(field);

    if (!next.current || !picked) {
      return;
    }

    const { at, isBold: asked } = next.current;

    if (picked.end > at) {
      drawParts(field, setBold(readParts(field), { end: picked.end, isBold: asked, start: at }));
      select(field, picked);
    }

    next.current = { at: picked.end, isBold: asked };
  }

  function save(field: HTMLElement) {
    // Redrawing a word a phone's keyboard still changes would type it twice.
    if (!isComposing.current) {
      settle(field);
    }

    const text = fromBoldParts(readParts(field));
    drawn.current = text;
    onChange(text);
  }

  function toggle() {
    const field = ref.current;
    const picked = field && readSelection(field);

    if (!picked) {
      return;
    }

    const parts = readParts(field);
    const toggled = toggleBold(parts, picked);
    const isCaret = picked.start === picked.end;
    const isTyping = next.current?.isBold === true;

    // No word to change here, or the end of one typed in bold: it's about what comes next.
    if (isCaret && (isTyping || fromBoldParts(toggled) === fromBoldParts(parts))) {
      next.current = { at: picked.end, isBold: !isTyping };
      setIsBold(!isTyping);
      return;
    }

    drawParts(field, toggled);
    select(field, picked);

    const isNowBold = isRangeBold(toggled, picked);
    const goesOn = isRangeBold(toggled, { end: picked.end + 1, start: picked.end });

    // Only the word is bold, not all that's typed after it.
    next.current = isCaret && isNowBold && !goesOn ? { at: picked.end, isBold: false } : null;
    setIsBold(isNowBold);
    save(field);
  }

  const typing = {
    onCompositionEnd: (event: React.CompositionEvent<HTMLElement>) => {
      isComposing.current = false;
      save(event.currentTarget);
    },
    onCompositionStart: () => {
      isComposing.current = true;
    },
    onInput: (event: React.InputEvent<HTMLElement>) => save(event.currentTarget),
  };

  return { isBold, pickedText, ref, toggle, typing };
}
