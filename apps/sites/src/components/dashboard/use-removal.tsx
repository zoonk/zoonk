"use client";

import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

/** On the control each row is left with, and last on what adds one, in the order they stand. */
export const AFTER_REMOVAL = { "data-after-removal": "" } as const;

/**
 * Takes a row out of a list without losing whoever is on the keyboard: the focus goes on to the row
 * that took its place, or to what adds one, and a screen reader hears what went.
 */
export function useRemoval() {
  const t = useExtracted();
  const list = useRef<HTMLDivElement>(null);
  const [removed, setRemoved] = useState<string | null>(null);

  function remove({
    event,
    index,
    name,
    onRemove,
  }: {
    event: React.MouseEvent;
    index: number;
    name: string;
    onRemove: () => void;
  }) {
    flushSync(() => {
      onRemove();
      setRemoved(name);
    });

    const left = [...(list.current?.querySelectorAll<HTMLElement>("[data-after-removal]") ?? [])];
    const next = left[index] ?? left.at(-1);

    // A finger on a phone would only get a keyboard it didn't ask for.
    if (event.detail === 0 || !(next instanceof HTMLInputElement)) {
      next?.focus({ preventScroll: true });
    }
  }

  return {
    list,
    /** Rendered from the start: a screen reader reads only what's added to a status it knows. */
    note: (
      <p className="sr-only" role="status">
        {removed !== null &&
          t({
            description:
              "Read out once a line or a link is taken out of a list. {name} is what it said.",
            message: "“{name}” removed",
            values: { name: removed },
          })}
      </p>
    ),
    remove,
  };
}
