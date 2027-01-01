import { useExtracted } from "next-intl";

/** What introduces a tip's wrong sentence and its fix to a screen reader, since the ✕ and ✓ are drawn. */
export function useTipLeads(): { correct: string; wrong: string } {
  const t = useExtracted();

  return {
    correct: t({
      description:
        "[spoken-lead-in] A screen reader introduction to the fixed sentence under the wrong one.",
      message: "Correct version",
    }),
    wrong: t({
      description:
        "[spoken-lead-in] A screen reader introduction to the wrong sentence a grammar tip crosses out, before its fix.",
      message: "Wrong",
    }),
  };
}
