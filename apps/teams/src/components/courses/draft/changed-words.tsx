"use client";

import { useSaid } from "@/components/practice/practice-words";
import { compareText } from "@zoonk/review/compare-text";

/** What a document says now, once: only what changed is struck, with what took its place after it. All of it, once it's gone. */
export function ChangedWords({ after, before }: { after: string; before: string }) {
  const said = useSaid();
  const parts = compareText({ after: after && said(after), before: said(before) });
  const isNew = parts.every(({ kind }) => kind !== "kept");
  // With nothing left of it, what it said comes first here too.
  const shown = isNew ? parts.toReversed() : parts;

  return shown.map(({ kind, text }, index) =>
    kind === "removed" ? (
      // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
      <span key={index}>
        <s className="text-muted-foreground font-normal">{text}</s>{" "}
      </span>
    ) : (
      text
    ),
  );
}
