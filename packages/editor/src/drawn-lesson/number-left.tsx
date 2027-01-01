"use client";

import { useExtracted } from "next-intl";

/** Under what somebody changed: its picture is drawn for the old number, and only a new drawing shows another. */
export function NumberLeft({ number }: { number: string }) {
  const t = useExtracted();

  return (
    <p className="text-destructive-text text-sm" role="alert">
      {t({
        description:
          "Under a line of a lesson whose number somebody changed. The lesson's picture is drawn for the old one. “Ask for a change” is a button on the same page, which has our AI draw it again.",
        message:
          "The picture still shows {number}. Ask for a change, and it’s drawn again for the new number.",
        values: { number },
      })}
    </p>
  );
}
