"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { BoldWords } from "./bold-words";
import { compareText } from "./compare-text";
import { MarkedWords } from "./marked-words";

/**
 * A text as it will read, with what changed marked, and what it replaced on a line of its own when
 * none of it stays. `isWhole` shows both in full, for what's read
 * as one thing, such as an address.
 */
export function ChangedText({
  after,
  before,
  isBrief,
  isWhole,
}: {
  after: string | null;
  before: string | null;
  /** Leaves out the sentences that stay, for a row in a list. */
  isBrief?: boolean;
  isWhole?: boolean;
}) {
  const parts = compareText({ after: after ?? "", before: before ?? "", isBrief, isWhole });
  const isReplaced = parts.length === 2 && parts.every((part) => part.kind !== "kept");

  return parts.map(({ kind, text }, index) => {
    if (kind === "kept") {
      // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
      return <BoldWords key={index} text={text} />;
    }

    const gap = kind === "removed" && parts[index + 1]?.kind === "added" && !/\s$/u.test(text);

    return (
      // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
      <span className={cn(isReplaced && "block")} key={index}>
        <MarkedWords kind={kind} text={text} />
        {gap && " "}
      </span>
    );
  });
}
