"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { Held } from "./held";

/** A whole number up to 999,999 in plain digits, Japanese full-width ones (１２３) included. */
function readCount(value: string): string | null {
  const digits = value
    .normalize("NFKC")
    .trim()
    .replaceAll(/[.,\s](?=\d{3}(?!\d))/gu, "")
    .replace(/^0+(?=\d)/u, "");

  return /^\d{0,6}$/u.test(digits) ? digits : null;
}

/** One line of the example bill a person can change: what it counts, what that costs and its number. */
export function BillCount({
  cost,
  count,
  name,
  onCount,
  stops,
}: {
  cost: (count: number) => string;
  count: number;
  name: string;
  onCount: (count: number) => void;
  stops: number[];
}) {
  const id = useId();
  const locale = useAppLocale();
  /** What the field holds while someone types in it, empty included. */
  const [typed, setTyped] = useState<string | null>(null);
  /** The most this line has counted, so a drag after a longer typed number moves nothing. */
  const [most, setMost] = useState(stops.at(-1) ?? count);

  /** Often not the largest: “$3.60” is wider than “$600”. */
  const longest = [...stops, most]
    .map((stop) => cost(stop))
    .toSorted((first, second) => second.length - first.length)[0];

  const amount = new Intl.NumberFormat(getFormattingLocale(locale)).format(count);

  function type(value: string) {
    const digits = readCount(value);

    if (digits === null) {
      return;
    }

    setTyped(digits);

    if (digits) {
      onCount(Number(digits));
      setMost(Math.max(most, Number(digits)));
    }
  }

  /** Typing happens on plain digits: a mark between thousands would send the caret to the end. */
  function edit(input: HTMLInputElement) {
    flushSync(() => setTyped(String(count)));
    input.select();
  }

  function slide(stop: number) {
    setTyped(null);
    onCount(stops[stop] ?? count);
  }

  return (
    <div className="brands-count">
      <div className="brands-count-line" data-markdown="skip">
        <label htmlFor={id}>{name}</label>
        <Held longest={longest}>{cost(count)}</Held>
      </div>
      <input
        autoComplete="off"
        className="brands-count-field"
        id={id}
        inputMode="numeric"
        onBlur={() => setTyped(null)}
        onChange={(event) => {
          const { nativeEvent } = event;

          // Changing the text a Japanese keyboard is still composing would double its digits.
          if (nativeEvent instanceof InputEvent && nativeEvent.isComposing) {
            setTyped(event.target.value);
          } else {
            type(event.target.value);
          }
        }}
        onCompositionEnd={(event) => type(readCount(event.currentTarget.value) ?? String(count))}
        onFocus={(event) => edit(event.target)}
        // Safari drops the selection when the mouse is let go.
        onMouseUp={(event) => event.preventDefault()}
        type="text"
        value={typed ?? amount}
      />
      <input
        aria-label={name}
        aria-valuetext={`${amount}, ${cost(count)}`}
        className="st-range"
        max={stops.length - 1}
        min={0}
        onChange={(event) => slide(event.target.valueAsNumber)}
        type="range"
        value={Math.max(
          stops.findLastIndex((stop) => stop <= count),
          0,
        )}
      />
    </div>
  );
}
