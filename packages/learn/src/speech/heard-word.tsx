"use client";

import { useExtracted } from "next-intl";

export type HeardWordStatus = "correct" | "different" | "missed";

/** How a graded word reads: never by color alone, so a different word is wavy and a missed one struck. */
export const HEARD_WORD_TONE: Record<HeardWordStatus, string> = {
  correct: "text-success-text",
  different: "text-destructive-text underline decoration-wavy underline-offset-4",
  missed: "text-muted-foreground line-through",
};

export function HeardWordLabel({
  word,
}: {
  word: { heard: string | null; status: HeardWordStatus; text: string };
}) {
  const t = useExtracted();

  return (
    <>
      {word.text}
      {word.status !== "correct" && (
        <span className="sr-only">
          {word.status === "missed"
            ? t("(not heard)")
            : t("(heard as {heard})", { heard: word.heard ?? "" })}
        </span>
      )}
    </>
  );
}
