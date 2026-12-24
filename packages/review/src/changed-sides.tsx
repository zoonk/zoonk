"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { Fragment } from "react";
import { BoldWords } from "./bold-words";
import { type TextPart, compareText } from "./compare-text";
import { MarkedWords } from "./marked-words";

export type ChangedValue = {
  /** Shown whole and marked, such as an id's name or JSON, instead of sentence by sentence. */
  isWhole?: boolean;
  isCode?: boolean;
  text: string | null;
};

/** One side's text: what it shares with the other, and what only it says. */
function toSide({
  after,
  before,
  side,
}: {
  after: ChangedValue;
  before: ChangedValue;
  side: "after" | "before";
}): TextPart[] {
  const own = side === "after" ? "added" : "removed";

  const parts = compareText({
    after: after.text ?? "",
    before: before.text ?? "",
    isWhole: after.isWhole || before.isWhole,
  });

  return parts.filter((part) => part.kind === own || part.kind === "kept");
}

function ValueSide({
  after,
  before,
  label,
  none,
  side,
}: {
  after: ChangedValue;
  before: ChangedValue;
  label: string;
  none: string;
  side: "after" | "before";
}) {
  const value = side === "after" ? after : before;
  const parts = toSide({ after, before, side });

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <p
        className={cn(
          "min-h-10 flex-1 rounded-lg border px-3 py-2 text-sm leading-6 wrap-break-word whitespace-pre-wrap",
          value.isCode && "font-mono text-xs",
        )}
      >
        {value.text === null && <span className="text-muted-foreground">{none}</span>}
        {parts.map(({ kind, text }, index) =>
          kind === "kept" ? (
            // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
            <Fragment key={index}>{value.isCode ? text : <BoldWords text={text} />}</Fragment>
          ) : (
            // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
            <MarkedWords isCode={value.isCode} key={index} kind={kind} text={text} />
          ),
        )}
      </p>
    </div>
  );
}

/** A value before and after, side by side, with the text only one side has marked. */
export function ChangedSides({
  after,
  before,
  words,
}: {
  after: ChangedValue;
  before: ChangedValue;
  words: { after: string; before: string; none: string };
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ValueSide
        after={after}
        before={before}
        label={words.before}
        none={words.none}
        side="before"
      />
      <ValueSide after={after} before={before} label={words.after} none={words.none} side="after" />
    </div>
  );
}
